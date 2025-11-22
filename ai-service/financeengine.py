import logging
from pydantic import BaseModel
from typing import Literal, Optional, List, Any
import math
# Assuming immo is available in your environment
from immo import RateLimitedAPIClient, RealEstateAnalyzer

# --- LOGGING CONFIGURATION ---
logging.basicConfig(
    level=logging.DEBUG, # Set to INFO for production, DEBUG for development
    format='%(asctime)s [%(levelname)s] %(name)s: %(message)s',
    datefmt='%H:%M:%S'
)
logger = logging.getLogger("FinanceEngine")

# --- KONFIGURATION (Hier Werte für Hackathon anpassen) ---
PORT = 8001
CLOSING_COSTS_PERCENT = 0.10   # 10% Kaufnebenkosten
MIN_DOWN_PAYMENT = 0.20        # 20% Eigenkapital-Quote (Soft Rule)
MAX_DTI = 0.40                 # Max 40% vom Netto für Kreditrate
MORTGAGE_RATE = 0.045          # 4.5% Bauzins
MORTGAGE_REPAYMENT = 0.02      # 2.0% Tilgung
DEFAULT_FALLBACK_PRICE = 400000  # Fallback Preis, wenn API fehlschlägt

DEFAULT_SQM_PRICE = 3000

# Rendite-Erwartung für Sparpläne
SAVINGS_INTEREST = {"low": 0.00, "medium": 0.03, "high": 0.05}

# --- 1. DATA CONTRACTS (FROZEN STATE) ---

class Financials(BaseModel):
    net_income: float
    current_equity: float
    existing_monthly_liabilities: float = 0.0

class Variables(BaseModel):
    monthly_savings: Optional[float] = None
    target_price: Optional[float] = None
    target_years: Optional[int] = None
    type: Optional[Literal["APPARTMENTBUY", "HOUSEBUY", "LANDBUY", "GARAGEBUY", "OFFICEBUY"]] = None
    city_or_region_input: str = "Deutschland"
    approx_size: Optional[int] = None

class Strategy(BaseModel):
    risk_tolerance: Literal["low", "medium", "high"] = "medium"

class CalculationRequest(BaseModel):
    mode: Literal["solve_for_time", "solve_for_budget", "solve_for_savings"]
    financials: Financials
    variables: Variables
    strategy: Strategy

# Output Model
class TimelinePoint(BaseModel):
    month: int
    equity: float

class CalculationResult(BaseModel):
    success: bool
    result_value: float      # Das Ergebnis (Jahre, Euro oder Sparrate)
    result_unit: str         # "Jahre", "Euro", "Euro/Monat"
    message: str             # Text für den NPC
    details: dict            # Zusatzinfos (Max Kredit, Gesamtkosten etc.)
    timeline: List[TimelinePoint]

# --- 2. HELPER FUNCTIONS ---

def estimate_price(region: str, size: int, type: str) -> float:
    logger.debug(f"Fetching price estimate for {region}, Size: {size}, Type: {type}")
    
    # API Setup
    req = RateLimitedAPIClient("https://thinkimmo-api.mgraetz.de/", "")
    analyzer = RealEstateAnalyzer(req)

    try:
        price = analyzer.calculate_median_price(region, type, size)
        logger.info(f"API Price returned: {price:,.2f}")
    except Exception as e: # Catch generic to ensure fallback works
        logger.warning(f"Price API failed: {e}. Using Fallback: {DEFAULT_FALLBACK_PRICE}")
        if size:
            price = size * DEFAULT_SQM_PRICE
        else:
            price = DEFAULT_FALLBACK_PRICE 
    return price

def get_max_loan_amount(net_income, liabilities):
    # Wie viel Rate kann er zahlen?
    disposable_for_loan = (net_income - liabilities) * MAX_DTI
    
    if disposable_for_loan <= 0:
        logger.warning(f"Disposable income for loan is <= 0 ({disposable_for_loan}). Max loan set to 0.")
        return 0
    
    # Annuität = (Kreditbetrag * (Zins + Tilgung))
    annuity_factor = MORTGAGE_RATE + MORTGAGE_REPAYMENT
    max_loan = (disposable_for_loan * 12) / annuity_factor
    
    logger.debug(f"Loan Calc: Net={net_income}, Liab={liabilities}, Disp={disposable_for_loan:.2f}, MaxLoan={max_loan:,.2f}")
    return max_loan

# --- 3. MAIN SOLVER LOGIC ---

def solve(req: CalculationRequest):
    logger.info(f"=== START CALCULATION: Mode [{req.mode}] ===")
    logger.debug(f"Request Payload: {req.model_dump_json()}")

    # A. Preprocessing
    # Preis ermitteln (Input oder Schätzung)
    if req.variables.target_price:
        price = req.variables.target_price
        logger.info(f"Using User-Defined Target Price: {price:,.2f}")
    else:
        price = estimate_price(req.variables.city_or_region_input, req.variables.approx_size, req.variables.type)

    closing_costs = price * CLOSING_COSTS_PERCENT
    max_loan = get_max_loan_amount(req.financials.net_income, req.financials.existing_monthly_liabilities)
    
    total_needed = price + closing_costs
    logger.info(f"Financial Snapshot: Total Needed={total_needed:,.2f}, Max Loan Potential={max_loan:,.2f}")

    # Rendite für Simulation
    annual_interest = SAVINGS_INTEREST[req.strategy.risk_tolerance]
    monthly_interest = annual_interest / 12
    logger.debug(f"Strategy '{req.strategy.risk_tolerance}' -> Annual Interest: {annual_interest*100}%")

    timeline = []
    
    # --- MODE 1: ZEIT (Wann?) ---
    if req.mode == "solve_for_time":
        savings = req.variables.monthly_savings or 0
        equity = req.financials.current_equity
        months = 0
        target_cash_min = (price * MIN_DOWN_PAYMENT) + closing_costs
        
        logger.debug(f"Simulating Timeline. Start Equity: {equity}, Savings: {savings}, Min Cash Needed: {target_cash_min:,.2f}")

        # Simulation Loop
        is_ready = False
        while months < 600: # Max 50 Jahre
            loan_needed = (price + closing_costs) - equity
            
            # Check requirements
            if equity >= target_cash_min and loan_needed <= max_loan:
                is_ready = True
                break
            
            # Zinseszins & Sparen
            months += 1
            equity += equity * monthly_interest
            equity += savings
            
            if months % 12 == 0:
                timeline.append(TimelinePoint(month=months, equity=round(equity)))
        
        if is_ready:
            years = round(months / 12, 1)
            logger.info(f"Success: Target reached in {years} years.")
            return CalculationResult(
                success=True, result_value=years, result_unit="Jahre",
                message=f"In {years} Jahren hast du genug Eigenkapital!",
                details={"total_needed": price+closing_costs, "max_loan": max_loan},
                timeline=timeline
            )
        else:
            logger.warning("Simulation timed out (>50 years).")
            return CalculationResult(
                success=False, result_value=50, result_unit="Jahre",
                message="Mit dieser Sparrate dauert es länger als 50 Jahre.",
                details={"max_loan": max_loan}, timeline=[]
            )

    # --- MODE 2: BUDGET (Wie viel Haus?) ---
    elif req.mode == "solve_for_budget":
        years = req.variables.target_years or 5
        savings = req.variables.monthly_savings or 0
        
        logger.debug(f"Calculating Budget. Horizon: {years} years, Savings: {savings}")

        # 1. Equity in X Jahren berechnen
        months = years * 12
        future_equity = req.financials.current_equity
        
        for m in range(1, months + 1):
            future_equity += future_equity * monthly_interest
            future_equity += savings
            if m % 12 == 0:
                timeline.append(TimelinePoint(month=m, equity=round(future_equity)))
        
        affordable_price = (future_equity + max_loan) / (1 + CLOSING_COSTS_PERCENT)
        logger.info(f"Budget Result: Future Equity={future_equity:,.2f}, Affordable Price={affordable_price:,.2f}")
        
        return CalculationResult(
            success=True, result_value=round(affordable_price), result_unit="Euro",
            message=f"Du kannst dir dann eine Immobilie für ca. {int(affordable_price)} € leisten.",
            details={"equity_in_future": round(future_equity), "max_loan": round(max_loan)},
            timeline=timeline
        )

    # --- MODE 3: SPARRATE (Wie viel sparen?) ---
    elif req.mode == "solve_for_savings":
        years = req.variables.target_years or 5
        
        total_cost = price * (1 + CLOSING_COSTS_PERCENT)
        min_equity_needed = total_cost - max_loan
        hard_equity_rule = (price * MIN_DOWN_PAYMENT) + closing_costs
        target_equity = max(min_equity_needed, hard_equity_rule)
        
        logger.debug(f"Savings Calc: Cost={total_cost:,.2f}, MaxLoan={max_loan:,.2f}, Target Equity={target_equity:,.2f}")

        # Was wird aus dem Startkapital ohne Sparen?
        future_equity_passive = req.financials.current_equity * ((1 + annual_interest) ** years)
        missing_cash = target_equity - future_equity_passive
        
        if missing_cash <= 0:
            needed_monthly = 0
            logger.info("No additional savings needed.")
        else:
            months = years * 12
            if monthly_interest > 0:
                needed_monthly = missing_cash * monthly_interest / (((1 + monthly_interest)**months) - 1)
            else:
                needed_monthly = missing_cash / months
            logger.info(f"Savings Needed: {needed_monthly:,.2f} / month")

        return CalculationResult(
            success=True, result_value=round(needed_monthly), result_unit="Euro/Monat",
            message=f"Du musst monatlich ca. {int(needed_monthly)} € zur Seite legen.",
            details={"target_equity": round(target_equity), "gap": round(missing_cash)},
            timeline=[]
        )

    logger.error("Unknown mode selected")
    return CalculationResult(success=False, result_value=0, result_unit="", message="Fehler", details={}, timeline=[])


if __name__ == "__main__":
    # Testaufruf
    test_req = CalculationRequest(
        mode="solve_for_time",
        financials=Financials(
            net_income=3500,
            current_equity=50000,
            existing_liabilities=0
        ),
        variables=Variables(
            monthly_savings=1000,
            city_or_region_input="Berlin",
            approx_size=75,
            type="APPARTMENTBUY"
        ),
        strategy=Strategy(risk_tolerance="medium")
    )
    result = solve(test_req)
    # Note: result is not logged here because it is returned to the caller, 
    # but typically the API handler would log the final response.