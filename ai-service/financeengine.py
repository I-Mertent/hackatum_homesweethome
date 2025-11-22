import logging
from pydantic import BaseModel
from typing import Literal, Optional, List, Any
import math
from immo import RateLimitedAPIClient, RealEstateAnalyzer

logging.basicConfig(
    level=logging.INFO, 
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


# --- KONFIGURATION (Hier Werte für Hackathon anpassen) ---
PORT = 8001
CLOSING_COSTS_PERCENT = 0.10   # 10% Kaufnebenkosten
MIN_DOWN_PAYMENT = 0.20        # 20% Eigenkapital-Quote (Soft Rule)
MAX_DTI = 0.40                 # Max 40% vom Netto für Kreditrate
MORTGAGE_RATE = 0.045          # 4.5% Bauzins
MORTGAGE_REPAYMENT = 0.02      # 2.0% Tilgung
DEFAULT_FALLBACK_PRICE = 400000  # Fallback Preis, wenn API fehlschlägt

# Mock-Preise pro m² (Falls User keinen Preis nennt)
REGION_PRICES = {
    "münchen": 9000, "hamburg": 7000, "berlin": 6000, 
    "köln": 5500, "frankfurt": 6500, "stuttgart": 6000,
    "leipzig": 3500, "dresden": 3000, "dorf": 2000
}
DEFAULT_SQM_PRICE = 3000

# Rendite-Erwartung für Sparpläne
SAVINGS_INTEREST = {"low": 0.00, "medium": 0.03, "high": 0.05}

# --- 1. DATA CONTRACTS (FROZEN STATE) ---

class Financials(BaseModel):
    net_income: float
    current_equity: float
    existing_liabilities: float = 0.0

class Variables(BaseModel):
    monthly_savings: Optional[float] = None
    target_price: Optional[float] = None
    target_years: Optional[int] = None
    type: Optional[Literal["APPARTMENTBUY", "HOUSEBUY", "LANDBUY", "GARAGEBUY", "OFFICEBUY"]] = None
    region_input: str = "Deutschland"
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
    req = RateLimitedAPIClient("https://thinkimmo-api.mgraetz.de/", "")
    analyzer = RealEstateAnalyzer(req)

    try:
        price = analyzer.calculate_median_price(region, type, size)
    except ValueError:
        # Fallback auf Durchschnittspreis
        price = DEFAULT_FALLBACK_PRICE # Default fallback price

    return price

def get_max_loan_amount(net_income, liabilities):
    # Wie viel Rate kann er zahlen?
    disposable_for_loan = (net_income - liabilities) * MAX_DTI
    if disposable_for_loan <= 0: return 0
    
    # Annuität = (Kreditbetrag * (Zins + Tilgung))
    # Kreditbetrag = Annuität / (Zins + Tilgung) (JÄHRLICH)
    annuity_factor = MORTGAGE_RATE + MORTGAGE_REPAYMENT
    max_loan = (disposable_for_loan * 12) / annuity_factor
    return max_loan

# --- 3. MAIN SOLVER LOGIC ---

def solve(req: CalculationRequest):
    logger.info(f"--- STARTING CALCULATION: Mode={req.mode} ---")

    # Log input data
    logger.info(f"Input Net Income: {req.financials.net_income} | Equity: {req.financials.current_equity}")
    logger.info(f"Input Region: {req.variables.region_input} | Size: {req.variables.approx_size} | Savings Rate: {req.variables.monthly_savings}")
    
    # A. Preprocessing
    # Preis ermitteln (Input oder Schätzung)
    if req.variables.target_price:
        price = req.variables.target_price
    else:
        price = estimate_price(req.variables.region_input, req.variables.approx_size, req.variables.type)

    closing_costs = price * CLOSING_COSTS_PERCENT
    max_loan = get_max_loan_amount(req.financials.net_income, req.financials.existing_liabilities)
    
    # Log key calculated values
    logger.info(f"Maximum possible loan (Max DTI): {max_loan}")
    logger.info(f"Estimated total cost incl. closing costs: {price + closing_costs}")
    
    # Rendite für Simulation
    annual_interest = SAVINGS_INTEREST[req.strategy.risk_tolerance]
    monthly_interest = annual_interest / 12

    timeline = []
    
    # --- MODE 1: ZEIT (Wann?) ---
    if req.mode == "solve_for_time":
        if req.variables.monthly_savings is None:
            # Fallback, falls null
            savings = 0 
        else:
            savings = req.variables.monthly_savings

        equity = req.financials.current_equity
        months = 0
        target_cash_min = (price * MIN_DOWN_PAYMENT) + closing_costs
        
        # Simulation Loop
        is_ready = False
        while months < 600: # Max 50 Jahre
            # Check: Haben wir genug Cash UND ist der Restkredit klein genug?
            loan_needed = (price + closing_costs) - equity
            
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
            return CalculationResult(
                success=True, result_value=years, result_unit="Jahre",
                message=f"In {years} Jahren hast du genug Eigenkapital!",
                details={"total_needed": price+closing_costs, "max_loan": max_loan},
                timeline=timeline
            )
        else:
             return CalculationResult(
                success=False, result_value=50, result_unit="Jahre",
                message="Mit dieser Sparrate dauert es länger als 50 Jahre.",
                details={"max_loan": max_loan}, timeline=[]
            )

    # --- MODE 2: BUDGET (Wie viel Haus?) ---
    elif req.mode == "solve_for_budget":
        years = req.variables.target_years or 5
        savings = req.variables.monthly_savings or 0
        
        # 1. Equity in X Jahren berechnen
        months = years * 12
        future_equity = req.financials.current_equity
        
        # Simplifizierte Loop für Timeline
        for m in range(1, months + 1):
            future_equity += future_equity * monthly_interest
            future_equity += savings
            if m % 12 == 0:
                timeline.append(TimelinePoint(month=m, equity=round(future_equity)))
        
        # 2. Max Preis berechnen
        # Formel: Wir haben Cash C und MaxKredit L.
        # Gesamtkosten = Preis * (1 + Nebenkosten)
        # Gesamtkosten = C + L
        # Preis = (C + L) / (1 + Nebenkosten)
        
        affordable_price = (future_equity + max_loan) / (1 + CLOSING_COSTS_PERCENT)
        
        return CalculationResult(
            success=True, result_value=round(affordable_price), result_unit="Euro",
            message=f"Du kannst dir dann eine Immobilie für ca. {int(affordable_price)} € leisten.",
            details={"equity_in_future": round(future_equity), "max_loan": round(max_loan)},
            timeline=timeline
        )

    # --- MODE 3: SPARRATE (Wie viel sparen?) ---
    elif req.mode == "solve_for_savings":
        years = req.variables.target_years or 5
        
        # Ziel: Wir brauchen genug Cash, damit Loan <= MaxLoan
        total_cost = price * (1 + CLOSING_COSTS_PERCENT)
        min_equity_needed = total_cost - max_loan
        
        # Hard Constraint: Mindestens 20% + Nebenkosten müssen da sein
        hard_equity_rule = (price * MIN_DOWN_PAYMENT) + closing_costs
        
        target_equity = max(min_equity_needed, hard_equity_rule)
        
        # Was wird aus dem Startkapital ohne Sparen?
        future_equity_passive = req.financials.current_equity * ((1 + annual_interest) ** years)
        
        missing_cash = target_equity - future_equity_passive
        
        if missing_cash <= 0:
            needed_monthly = 0
        else:
            # Annuitätenformel für Sparrate umstellen
            # Vereinfacht: Betrag / Monate (Zinsen ignorieren wir hier als Puffer/Bonus)
            # Oder korrekt: PMT Formel
            months = years * 12
            if monthly_interest > 0:
                needed_monthly = missing_cash * monthly_interest / (((1 + monthly_interest)**months) - 1)
            else:
                needed_monthly = missing_cash / months

        return CalculationResult(
            success=True, result_value=round(needed_monthly), result_unit="Euro/Monat",
            message=f"Du musst monatlich ca. {int(needed_monthly)} € zur Seite legen.",
            details={"target_equity": round(target_equity), "gap": round(missing_cash)},
            timeline=[]
        )

    return CalculationResult(success=False, result_value=0, result_unit="", message="Fehler", details={}, timeline=[])


if __name__ == "__main__":
    # Testaufruf
    test_req = CalculationRequest(
        mode="solve_for_time",
        financials=Financials(
            net_income=1,
            current_equity=10,
            existing_liabilities=500
        ),
        variables=Variables(
            monthly_savings=800,
        ),
        strategy=Strategy(risk_tolerance="medium")
    )
    result = solve(test_req)
    logger.info(f"Calculation Result: {result.model_dump_json()}")