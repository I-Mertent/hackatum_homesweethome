# HomeSweetHome

## Project Description
**Home Sweet Home** is an AI-powered conversational financial coach designed to convert users with vague homeownership goals into leads with a concrete, actionable financial strategy. This acts as a dynamic lead nurturing tool for mortgage intermediaries.

Our AI companion, **Homy**, guides the user through complex financial concepts (budget, savings, timeline) by dynamically calculating solutions based on their responses.

## Architecture & Tech Stack

| Component        | Role                                                            | Technology                         | File / Location                        |
|-----------------|------------------------------------------------------------------|------------------------------------|-------------------------------|
| Frontend        | User Interface & Chat History Management                         | HTML/JS/CSS                | /frontend               |
| AI Service      | The Brain. Dialog management, data extraction, calling the Solver| Python (FastAPI, OpenAI GPT-4o-mini) | ai-service/logic.py          |
| Logic Engine    | The Calculator. Performs complex financial modeling (3 Solver Modes) | Python (Pydantic, Math)        | ai-service/financeengine.py   |

## AI Service & Financial Logic

The core logic revolves around three dynamic **Solver Modes**. The LLM analyzes user input, identifies which core variable is missing (set to `null`), and calls the appropriate solver mode to generate the financial outcome.

### Solver Modes

| Mode               | Goal (Variable Calculated) | Description                                                |
| :----------------- | :------------------------- | :--------------------------------------------------------- |
| `solve_for_time`   | **Target Years** | Calculates how long it will take to reach the goal.        |
| `solve_for_budget` | **Target Price** | Calculates the maximum affordable house price/loan size.   |
| `solve_for_savings`| **Monthly Savings** | Calculates the required monthly savings to meet the timeline.|

### API Contract (Frontend ↔ Backend)

The frontend communicates with the AI service using a single, robust endpoint, simplifying the integration.

| | Endpoint: `POST /chat` | |
| :--- | :--- | :--- |
| **Request (Input)** | `message` (str), `history` (List[...]) | Sends user text and full conversation context. |
| **Response (Output)** | `response` (str), `emotion` (str) | Returns Homy's text response and the emotion (e.g., `happy`, `sad`) for the character animation. |

## Setup & Running Instructions

To run the full application locally:

### 1. Setup
Run setup.sh to create a virtual environment and install packages from requirements.txt:

./setup.sh

### 2. Environment (.env)
Create a file named .env in the ai-service/ folder and add you OpenAI API key:

OPENAI_API_KEY="sk-proj-YOUR-KEY-HERE"

### 3. Start the Server
Navigate into the ai-service/ directory and start the FastAPI server: 

cd ai-service
uvicorn logic:app --reload

### 4. Launch the Frontend
Open the frontend/intro.html file in your web browser to start chatting! 

## Team
Frontend: [Serin Lee]  
AI/Backend: [Asuka Mengel]  
Financial Logic: [Imanuel Seidl]
