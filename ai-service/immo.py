import time
import random
import logging
import requests
import statistics
from datetime import datetime, timedelta
from typing import Dict, Any, Optional

# Setzen Sie das Logging-Level auf DEBUG, um die vollständige URL und den JSON-Body zu sehen.
logging.basicConfig(
    level=logging.WARNING, 
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

class APIError(Exception):
    """Custom exception for API failures after retries."""
    pass

class RateLimitedAPIClient:
    """
    Ein Wrapper um die API, der Rate Limiting, Caching und Wiederholungen 
    transparent handhabt.
    """
    
    def __init__(self, base_url: str, api_key: str = None, cache_ttl_seconds: int = 300):
        self.base_url = base_url.rstrip('/')
        
        # Header nur für Content-Type initialisieren
        self.headers = {
            "Content-Type": "application/json"
        }
        
        # WICHTIGE ÄNDERUNG: Authorization-Header nur setzen, wenn ein Schlüssel existiert
        if api_key:
            self.headers["Authorization"] = f"Bearer {api_key}"
            
        self.session = requests.Session()
        
        # Einfacher In-Memory-Cache: {url: (timestamp, data)}
        self._cache: Dict[str, tuple] = {} 
        self.cache_ttl = cache_ttl_seconds

    def _get_cache_key(self, endpoint: str, params: dict) -> str:
        """Erzeugt einen eindeutigen Schlüssel für den Cache basierend auf dem Endpunkt und sortierten Parametern."""
        param_str = "&".join([f"{k}={v}" for k, v in sorted(params.items())]) if params else ""
        return f"{endpoint}?{param_str}"

    def _get_from_cache(self, key: str) -> Optional[Any]:
        """Ruft Daten aus dem Cache ab, falls vorhanden und nicht abgelaufen."""
        if key in self._cache:
            timestamp, data = self._cache[key]
            if datetime.now() - timestamp < timedelta(seconds=self.cache_ttl):
                logger.info(f"Cache HIT for {key}")
                return data
            else:
                # Abgelaufenen Eintrag entfernen
                del self._cache[key]
        return None

    def _save_to_cache(self, key: str, data: Any):
        """Speichert die erfolgreiche Antwort im Cache."""
        self._cache[key] = (datetime.now(), data)

    def _calculate_backoff(self, attempt: int, base_delay: int = 1) -> float:
        """
        Berechnet die Wartezeit unter Verwendung von exponentiellem Backoff mit Jitter.
        """
        sleep_time = (base_delay * (2 ** attempt)) 
        # Fügt Jitter (0-1000ms) hinzu, um "Thundering Herd"-Probleme zu vermeiden
        jitter = random.uniform(0, 1)
        return sleep_time + jitter

    def request(self, method: str, endpoint: str, params: dict = None, json_data: dict = None, max_retries: int = 5) -> Any:
        """
        Die Kernmethode, die die Sicherheitslogik abwickelt.
        """
        url = f"{self.base_url}/{endpoint.lstrip('/')}"
        cache_key = self._get_cache_key(endpoint, params)
        
        # --- FIX & DEBUGGING: URL und JSON Body separat protokollieren ---
        
        # 1. URL für Logging vorbereiten (enthält nur Query-Parameter, da der Body JSON ist)
        temp_req = requests.Request(method.upper(), url, params=params)
        prepared_url_for_log = self.session.prepare_request(temp_req).url
        
        logger.debug(f"SENDING TO URL: {prepared_url_for_log}")
        if json_data:
            # Protokolliert den tatsächlichen JSON-Body, der gesendet wird
            logger.debug(f"SENDING JSON BODY (DTO): {json_data}")
        logger.debug(f"HEADERS: {self.headers}") # Zeigt, ob der Auth-Header gesendet wird
        # -------------------------------------------------------------------

        # 2. Cache prüfen (nur für GET-Anfragen oder für den ThinkImmo-Endpunkt)
        if method.upper() == "GET" or endpoint == "thinkimmo":
            cached_data = self._get_from_cache(cache_key)
            if cached_data:
                return cached_data

        attempt = 0
        while attempt < max_retries:
            try:
                # WICHTIG: Hier verwenden wir die saubere requests.session.request,
                # die 'params' als Query-String und 'json_data' als JSON-Body korrekt sendet.
                response = self.session.request(
                    method, 
                    url, 
                    headers=self.headers, 
                    params=params,
                    json=json_data,  
                    timeout=10 
                )

                # 3. Erfolg behandeln: AKZEPTIERE 200 (OK) UND 201 (Created)
                if response.status_code in (200, 201):
                    data = response.json()
                    # Cache-Speicherung nach erfolgreichem Abruf
                    if method.upper() == "GET" or endpoint == "thinkimmo":
                        self._save_to_cache(cache_key, data)
                    return data

                # 4. Rate Limiting behandeln (429)
                elif response.status_code == 429:
                    retry_after = response.headers.get("Retry-After")
                    
                    if retry_after:
                        try:
                            wait_time = int(retry_after)
                        except ValueError:
                            wait_time = self._calculate_backoff(attempt)
                        logger.warning(f"Rate Limit erreicht. Server wünscht Wartezeit: {wait_time}s")
                    else:
                        wait_time = self._calculate_backoff(attempt)
                        logger.warning(f"Rate Limit erreicht. Wartezeit: {wait_time:.2f}s (Versuch {attempt+1}/{max_retries})")
                    
                    time.sleep(wait_time)
                    attempt += 1
                    continue

                # 5. Serverfehler behandeln (5xx)
                elif 500 <= response.status_code < 600:
                    wait_time = self._calculate_backoff(attempt)
                    logger.warning(f"Serverfehler {response.status_code}. Versuche erneut in {wait_time:.2f}s")
                    time.sleep(wait_time)
                    attempt += 1
                    continue

                # 6. Clientfehler behandeln (4xx) - keine Wiederholung
                else:
                    logger.error(f"Clientfehler {response.status_code}: {response.text}")
                    response.raise_for_status()

            except requests.exceptions.RequestException as e:
                # Netzwerkprobleme behandeln
                wait_time = self._calculate_backoff(attempt)
                logger.error(f"Netzwerkfehler: {e}. Versuche erneut in {wait_time:.2f}s")
                time.sleep(wait_time)
                attempt += 1

        raise APIError(f"Fehler beim Abrufen von {url} nach {max_retries} Versuchen.")

# ---------------------------------------------------------
# Business Logic Module
# ---------------------------------------------------------

class RealEstateAnalyzer:
    def __init__(self, client: RateLimitedAPIClient):
        self.client = client

    def calculate_median_price(self, region: str, property_type:str, size) -> float:
        """
        Berechnet den Durchschnittspreis unter Verwendung einer einfachen GET-Suche.
        """
        logger.info(f"Starte GET-Berechnung für Region: {region}")
        
        properties:list = self.search_with_dto(region, property_type, size)
        if len(properties) == 0:
            raise ValueError("Keine Immobilien gefunden für die angegebene Region und Größe.")
        
        prices = [d["buyingPrice"] for d in properties if d.get("buyingPrice") is not None]
        median_price = statistics.median(prices)
        
        return median_price

    def search_with_dto(self, region: str, property_type: str, size) -> list:
        """
        Ruft Immobiliendaten unter Verwendung des ThinkImmoRequestDto (POST an /thinkimmo) ab.
        """
        dto_criteria = {
            "active": True,
            "type": property_type,
            "sortBy": "desc",
            "sortKey": "publishDate",
            "size": 200,
            "geoSearches": {
                "geoSearchQuery": region,
                "geoSearchType": "town"
             }
        }
        logger.info("Sende Such-DTO an /thinkimmo...")
        data = self.client.request("POST", "thinkimmo", json_data=dto_criteria)
        
        properties = data.get("results", [])
        if not properties:
            logger.info("Keine Immobilien für DTO-Suche gefunden.")
            return []
        if size:
            properties = list(filter(lambda p: (0.8*size <= p["squareMeter"] <= 1.2*size if p["squareMeter"] else False),properties))
        
        logger.info(f"Gefunden: {len(properties)} Immobilien.")
        return properties


# ---------------------------------------------------------
# Mock Server & Beispielnutzung (Nur zur Demonstration)
# ---------------------------------------------------------

if __name__ == "__main__":
    # This section mocks the requests library so you can run this file
    # and see the logic without a real API key.

    requester: RateLimitedAPIClient = RateLimitedAPIClient("https://thinkimmo-api.mgraetz.de/", "")

    real = RealEstateAnalyzer(requester)

    print(real.calculate_median_price("Berlin", None, 80))
    