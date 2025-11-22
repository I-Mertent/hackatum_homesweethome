# HomeSweetHome (Hackathon MVP)

## Project Goal
To build a conversational AI financial coach (Kirby) that guides users from having no plan to having a concrete, actionable strategy for home ownership. This serves as a lead nurturing tool for the mortgage intermediary.

## Architecture & Tech Stack

| Component        | Role                                                            | Technology                         | File                          |
|-----------------|------------------------------------------------------------------|------------------------------------|-------------------------------|
| Frontend        | User Interface & Chat History Management                         | HTML/JS/CSS (TBD)                  | /frontend (TBD)               |
| AI Service      | The Brain. Dialog management, data extraction, calling the Solver| Python (FastAPI, OpenAI GPT-4o-mini) | ai-service/logic.py          |
| Logic Engine    | The Calculator. Performs complex financial modeling (3 Solver Modes) | Python (Pydantic, Math)        | ai-service/financeengine.py   |

## Setup & Running the Backend

### 1. Requirements (in requirements.txt)
fastapi  
uvicorn  
openai  
pydantic  
python-dotenv

### 2. Environment (.env)
Create this file in the ai-service/ folder:

OPENAI_API_KEY="sk-proj-YOUR-KEY-HERE"

### 3. Start Command (Inside ai-service/)
uvicorn logic:app --reload

The server runs on http://127.0.0.1:8000.

## API Contract (Confirmed)
The AI service handles the full conversational loop via a single endpoint.

### Endpoint
POST /chat

### Request (Input from Frontend)
Keys:  
message (str)  
history (List[...])

### Response (Output to Frontend)
Keys:  
response (str)  
emotion (str)

## Solver Modes
The LLM determines which variable must be set to null in the input to be calculated by the solver:

solve_for_time: Calculates Target Years.  
solve_for_budget: Calculates Target Price.  
solve_for_savings: Calculates Monthly Savings.

## Team
Frontend: [Name]  
AI/Backend: [Name]  
Financial Logic: [Name]
