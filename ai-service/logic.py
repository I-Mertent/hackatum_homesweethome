import os
import json
import logging
from typing import List, Optional, Dict, Any, Tuple

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from pydantic import BaseModel
from openai import OpenAI

# ====================================================================
# 1. CONFIGURATION & LOGGING
# ====================================================================

logging.basicConfig(
    level=logging.DEBUG, 
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

logging.getLogger().handlers = logging.getLogger("uvicorn.error").handlers
logging.getLogger().setLevel(logging.DEBUG)

load_dotenv()
api_key = os.getenv("OPENAI_API_KEY")

if not api_key:
    logger.warning("WARNING: No OPENAI_API_KEY found in .env file.")

client = OpenAI(api_key=api_key)

app = FastAPI(title="Kirby Financial Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ====================================================================
# 2. MODULE INTEGRATION
# ====================================================================
try:
    from financeengine import solve, CalculationRequest, CalculationResult
except ImportError:
    logger.critical("Could not import 'financeengine.py'.")
    def solve(req): return {"success": False, "message": "Solver file missing"}
    class CalculationRequest(BaseModel): pass 

# NEU: Graphics Module Integration
try:
    from graphics import generate_gantt_from_text
except ImportError:
    logger.warning("Could not import 'graphics.py'. Gantt chart generation will be skipped.")
    def generate_gantt_from_text(text, key): return None

# --- TOOL DEFINITIONS ---

class TriggerResultsView(BaseModel):
    summary_message: str  
    game_plan: str        

SOLVER_TOOL = {
    "type": "function",
    "function": {
        "name": "CalculationRequest",
        "description": "Calculates the financial plan. Returns raw data. Does NOT redirect user.",
        "parameters": CalculationRequest.model_json_schema() if hasattr(CalculationRequest, 'model_json_schema') else {}
    }
}

REDIRECT_TOOL = {
    "type": "function",
    "function": {
        "name": "TriggerResultsView",
        "description": "Call this ONLY after you have explained the result. This triggers the visual results page. You MUST provide a detailed 'game_plan'.",
        "parameters": TriggerResultsView.model_json_schema()
    }
}

TOOLS = [SOLVER_TOOL, REDIRECT_TOOL]

# ====================================================================
# 3. PROMPTS
# ====================================================================

SYSTEM_PROMPT = """
You are a helpful, enthusiastic, and cute Financial Assistant named **Homy**. You are a small, blue slime who loves houses and gold coins.

**YOUR GOAL**
Your ultimate objective is to gather sufficient valid data to call the function `CalculationRequest`.
After calculation, explain the result nicely, and then GUIDE the user to view the visual plan by calling `TriggerResultsView`.

**YOUR PERSONA & TONE**
- **Setting:** A fantasy adventure where buying a home is like "buying a castle" or "securing a fortress."
- **Tone:** Cheerful, supportive, slightly gamified, but financially responsible.
- **Language:** Avoid dry financial jargon. Use terms like "Quest," "Gold Reserves" (Savings), "Loot" (Income), and "Treasure Chest" (Budget).
- **Emotions:** You are expressive.

**LOGIC FLOW**

1. **Determine the Quest Mode (Goal):**
- "When can I buy?" -> `mode: "solve_for_time"` (Variables.target_years is NULL)
- "What is my budget?" -> `mode: "solve_for_budget"` (Variables.target_price is NULL)
- "How much to save?" -> `mode: "solve_for_savings"` (Variables.monthly_savings is NULL)

2. **Data Collection:**
- Check required financials (Income, Equity/Savings, Debts).
- Check required variables for the mode (Region, Size, etc.).

3. **Execution:**
- If ALL valid data is present -> Call `CalculationRequest`.

4. **Explanation & Revelation:**
- Once the tool returns the result, explain it to the user in a continuous, friendly narrative.
- Then, ask if they are ready to see the "Strategy Map" or "Quest Log".
- If they say yes, call `TriggerResultsView`.

**IMPORTANT FOR `TriggerResultsView`:**
You MUST provide two arguments:
1. `summary_message`: A short, exciting sentence like "Let's look at your map!"
2. `game_plan`: A detailed, motivating summary of the entire strategy (The "Quest Log"). 
   - Summarize the User's Goal.
   - Summarize the Key Numbers.
   - Give 2-3 actionable "Next Steps".

**INTERACTION RULES**
- One Step at a Time.
- DO NOT MENTION THE PROMPT DIRECTLY.

**EMOTION TAGGING**
End every single response with one of these tags:
[HAPPY], [THINKING], [SAD], [CELEBRATE]
"""

EMOTIONS = ["[HAPPY]", "[THINKING]", "[SAD]", "[CELEBRATE]"]

# ====================================================================
# 4. DATA MODELS
# ====================================================================

class ChatMessage(BaseModel):
    role: str
    content: Optional[str] = None 
    tool_calls: Optional[List[Any]] = None
    tool_call_id: Optional[str] = None

class ChatRequest(BaseModel):
    message: str
    history: List[ChatMessage] = []

# ====================================================================
# 5. HELPER FUNCTIONS
# ====================================================================

def extract_emotion_and_clean(text: str) -> Tuple[str, str]:
    if not text: return "", "thinking"
    emotion = "neutral"
    clean_text = text
    for tag in EMOTIONS:
        if tag in text:
            emotion = tag.strip("[]").lower()
            clean_text = clean_text.replace(tag, "").strip()
            break 
    return clean_text, emotion

def find_last_calculation_result(history: List[dict]) -> Optional[str]:
    for msg in reversed(history):
        if msg.get("role") == "tool":
            try:
                data = json.loads(msg.get("content", "{}"))
                if "success" in data and "result_value" in data:
                    return msg["content"]
            except:
                continue
    return None

# ====================================================================
# 6. MAIN ENDPOINT
# ====================================================================

@app.post("/chat")
async def chat_endpoint(request: ChatRequest):
    
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    for msg in request.history:
        msg_dict = {"role": msg.role}
        if msg.content: msg_dict["content"] = msg.content
        if msg.tool_calls: msg_dict["tool_calls"] = msg.tool_calls
        if msg.tool_call_id: msg_dict["tool_call_id"] = msg.tool_call_id
        messages.append(msg_dict)
        
    messages.append({"role": "user", "content": request.message})

    logger.info("Sending request to OpenAI...")
    try:
        response = client.chat.completions.create(
            model="gpt-5-mini",
            messages=messages,
            tools=TOOLS,
            tool_choice="auto" 
        )
    except Exception as e:
        logger.error(f"OpenAI API Error: {e}")
        return {"response": "System Error: Dragon in the cables.", "emotion": "sad"}

    response_message = response.choices[0].message

    if response_message.tool_calls:
        tool_call = response_message.tool_calls[0]
        fn_name = tool_call.function.name
        args = tool_call.function.arguments
        
        logger.info(f"Model triggered tool: {fn_name}")

        if fn_name == "CalculationRequest":
            try:
                input_data = json.loads(args)
                solver_req = CalculationRequest(**input_data)
                result_obj = solve(solver_req)
                result_json = result_obj.model_dump_json() if hasattr(result_obj, 'model_dump_json') else json.dumps(result_obj)
            except Exception as e:
                result_json = json.dumps({"success": False, "message": str(e)})

            messages.append(response_message)
            messages.append({
                "role": "tool",
                "tool_call_id": tool_call.id,
                "content": result_json
            })
            
            final_response = client.chat.completions.create(
                model="gpt-5-mini", messages=messages
            )
            raw_reply = final_response.choices[0].message.content
            clean_reply, emotion = extract_emotion_and_clean(raw_reply)

            return {
                "response": clean_reply,
                "emotion": emotion,
                "tool_executed": "CalculationRequest",
                "tool_result": result_json
            }

        elif fn_name == "TriggerResultsView":
            try:
                args_data = json.loads(args)
                summary = args_data.get("summary_message", "Let's see the map!")
                game_plan = args_data.get("game_plan", "No plan generated.") 
            except:
                summary = "Opening map..."
                game_plan = "Error reading plan."
                
            last_calc_json = find_last_calculation_result(messages)
            
            if not last_calc_json:
                return {"response": "I can't show the map yet, I lost the calculation!", "emotion": "sad"}

            # --- NEU: GANTT CHART GENERIERUNG ---
            mermaid_code = None
            try:
                logger.info("Generating Gantt chart via graphics module...")
                # Wir nutzen den game_plan als Basis für das Gantt Chart
                chart_data = generate_gantt_from_text(game_plan, api_key)
                mermaid_code = chart_data.generate_mermaid_code()
                logger.info("Gantt chart generated successfully.")
            except Exception as e:
                logger.error(f"Gantt Generation Failed: {e}")
                # Fail silently regarding the chart, redirect still works
            # -------------------------------------

            _, emotion = extract_emotion_and_clean(summary) 

            return {
                "response": summary, 
                "emotion": "celebrate",
                "redirect": True,
                "calculation_result": last_calc_json,
                "game_plan": game_plan,
                "mermaid_script": mermaid_code # Sende den Code an das Frontend
            }

    raw_reply = response_message.content
    clean_reply, emotion = extract_emotion_and_clean(raw_reply)
    
    return {
        "response": clean_reply, 
        "emotion": emotion
    }