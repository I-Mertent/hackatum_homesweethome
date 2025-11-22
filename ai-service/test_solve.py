#!/usr/bin/env python3
"""
Test-Script für die solve() Funktion in financeengine.py
Testet alle drei Modi mit verschiedenen Szenarien
"""

from financeengine import solve, CalculationRequest, Financials, Variables, Strategy
import json

def print_result(result, test_name):
    """Schöne Ausgabe der Ergebnisse"""
    print(f"\n{'='*60}")
    print(f"TEST: {test_name}")
    print(f"{'='*60}")
    print(f"Erfolg: {result.success}")
    print(f"Ergebnis: {result.result_value} {result.result_unit}")
    print(f"Nachricht: {result.message}")
    print(f"Details: {json.dumps(result.details, indent=2)}")
    if result.timeline:
        print(f"Timeline (erste 5 Einträge):")
        for point in result.timeline[:5]:
            print(f"  Monat {point.month}: {point.equity:,.0f} €")
        if len(result.timeline) > 5:
            print(f"  ... und {len(result.timeline) - 5} weitere Einträge")
    print()

def test_solve_for_time():
    """Test: Wann kann ich mir eine Immobilie leisten?"""
    print("\n" + "="*60)
    print("MODUS 1: solve_for_time (Wann kann ich kaufen?)")
    print("="*60)
    
    # Test 1: Realistisches Szenario
    req1 = CalculationRequest(
        mode="solve_for_time",
        financials=Financials(
            net_income=3000,  # 3000€ netto
            current_equity=20000,  # 20k Eigenkapital
            existing_liabilities=500  # 500€ monatliche Verbindlichkeiten
        ),
        variables=Variables(
            monthly_savings=800,  # 800€ monatlich sparen
            target_price=400000,  # 400k Immobilie
            type="APPARTMENTBUY",
            region_input="München",
            approx_size=60
        ),
        strategy=Strategy(risk_tolerance="medium")
    )
    result1 = solve(req1)
    print_result(result1, "Test 1: Realistisches Szenario (München, 400k, 800€/Monat)")
    
    # Test 2: Sehr optimistisch
    req2 = CalculationRequest(
        mode="solve_for_time",
        financials=Financials(
            net_income=5000,
            current_equity=50000,
            existing_liabilities=0
        ),
        variables=Variables(
            monthly_savings=2000,
            target_price=500000,
            type="HOUSEBUY",
            region_input="Berlin",
            approx_size=100
        ),
        strategy=Strategy(risk_tolerance="high")
    )
    result2 = solve(req2)
    print_result(result2, "Test 2: Optimistisches Szenario (Berlin, 500k, 2000€/Monat)")
    
    # Test 3: Schwieriges Szenario (niedrige Sparrate)
    req3 = CalculationRequest(
        mode="solve_for_time",
        financials=Financials(
            net_income=2000,
            current_equity=10000,
            existing_liabilities=300
        ),
        variables=Variables(
            monthly_savings=200,  # Nur 200€/Monat
            target_price=300000,
            type="APPARTMENTBUY",
            region_input="Leipzig",
            approx_size=50
        ),
        strategy=Strategy(risk_tolerance="low")
    )
    result3 = solve(req3)
    print_result(result3, "Test 3: Schwieriges Szenario (Leipzig, 300k, nur 200€/Monat)")

def test_solve_for_budget():
    """Test: Wie viel Haus kann ich mir leisten?"""
    print("\n" + "="*60)
    print("MODUS 2: solve_for_budget (Wie viel kann ich mir leisten?)")
    print("="*60)
    
    # Test 1: Realistisches Szenario
    req1 = CalculationRequest(
        mode="solve_for_budget",
        financials=Financials(
            net_income=3500,
            current_equity=30000,
            existing_liabilities=400
        ),
        variables=Variables(
            monthly_savings=1000,
            target_years=5,  # In 5 Jahren
            type="APPARTMENTBUY",
            region_input="Hamburg",
            approx_size=70
        ),
        strategy=Strategy(risk_tolerance="medium")
    )
    result1 = solve(req1)
    print_result(result1, "Test 1: Realistisches Szenario (5 Jahre, 1000€/Monat)")
    
    # Test 2: Längerer Zeitraum
    req2 = CalculationRequest(
        mode="solve_for_budget",
        financials=Financials(
            net_income=4000,
            current_equity=50000,
            existing_liabilities=0
        ),
        variables=Variables(
            monthly_savings=1500,
            target_years=10,  # In 10 Jahren
            type="HOUSEBUY",
            region_input="Köln",
            approx_size=120
        ),
        strategy=Strategy(risk_tolerance="high")
    )
    result2 = solve(req2)
    print_result(result2, "Test 2: Längerer Zeitraum (10 Jahre, 1500€/Monat)")

def test_solve_for_savings():
    """Test: Wie viel muss ich sparen?"""
    print("\n" + "="*60)
    print("MODUS 3: solve_for_savings (Wie viel muss ich sparen?)")
    print("="*60)
    
    # Test 1: Realistisches Szenario
    req1 = CalculationRequest(
        mode="solve_for_savings",
        financials=Financials(
            net_income=3000,
            current_equity=25000,
            existing_liabilities=500
        ),
        variables=Variables(
            target_price=350000,
            target_years=5,
            type="APPARTMENTBUY",
            region_input="Frankfurt",
            approx_size=65
        ),
        strategy=Strategy(risk_tolerance="medium")
    )
    result1 = solve(req1)
    print_result(result1, "Test 1: Realistisches Szenario (350k in 5 Jahren)")
    
    # Test 2: Ambitioniertes Ziel
    req2 = CalculationRequest(
        mode="solve_for_savings",
        financials=Financials(
            net_income=4500,
            current_equity=40000,
            existing_liabilities=600
        ),
        variables=Variables(
            target_price=600000,
            target_years=7,
            type="HOUSEBUY",
            region_input="Stuttgart",
            approx_size=150
        ),
        strategy=Strategy(risk_tolerance="high")
    )
    result2 = solve(req2)
    print_result(result2, "Test 2: Ambitioniertes Ziel (600k in 7 Jahren)")

def test_edge_cases():
    """Test: Edge Cases und Grenzfälle"""
    print("\n" + "="*60)
    print("EDGE CASES")
    print("="*60)
    
    # Test 1: Sehr niedriges Einkommen
    req1 = CalculationRequest(
        mode="solve_for_budget",
        financials=Financials(
            net_income=1500,  # Sehr niedrig
            current_equity=5000,
            existing_liabilities=200
        ),
        variables=Variables(
            monthly_savings=300,
            target_years=5,
            type="APPARTMENTBUY",
            region_input="Dorf",
            approx_size=40
        ),
        strategy=Strategy(risk_tolerance="low")
    )
    result1 = solve(req1)
    print_result(result1, "Edge Case 1: Sehr niedriges Einkommen")
    
    # Test 2: Keine Sparrate
    req2 = CalculationRequest(
        mode="solve_for_time",
        financials=Financials(
            net_income=3000,
            current_equity=10000,
            existing_liabilities=0
        ),
        variables=Variables(
            monthly_savings=None,  # Keine Sparrate
            target_price=200000,
            type="APPARTMENTBUY",
            region_input="Leipzig",
            approx_size=50
        ),
        strategy=Strategy(risk_tolerance="low")
    )
    result2 = solve(req2)
    print_result(result2, "Edge Case 2: Keine Sparrate (nur Zinsen)")

def main():
    """Hauptfunktion - führt alle Tests aus"""
    print("\n" + "="*60)
    print("TEST-SUITE FÜR solve() FUNKTION")
    print("="*60)
    
    try:
        test_solve_for_time()
        test_solve_for_budget()
        test_solve_for_savings()
        test_edge_cases()
        
        print("\n" + "="*60)
        print("ALLE TESTS ABGESCHLOSSEN")
        print("="*60)
        
    except Exception as e:
        print(f"\n❌ FEHLER BEIM TESTEN: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    main()

