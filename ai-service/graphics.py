import os
import json
from typing import List, Optional
from datetime import date
from enum import Enum
from pydantic import BaseModel, Field
from dotenv import load_dotenv

# Try to import OpenAI, handle case if not installed
try:
    from openai import OpenAI
    OPENAI_AVAILABLE = True
except ImportError:
    OPENAI_AVAILABLE = False

# ==========================================
# 1. ENUMS & PYDANTIC MODELS (The AI Interface)
# ==========================================

class TaskState(str, Enum):
    """
    The state of a task.
    - 'active': Currently in progress.
    - 'crit': Critical path.
    - 'done': Completed.
    - 'future': Standard future task.
    """
    active = "active"
    done = "done"
    crit = "crit"
    future = "future" 

class GanttTask(BaseModel):
    """
    Represents a single milestone or task within the chart.
    """
    label: str = Field(..., description="The display name of the task")
    state: TaskState = Field(TaskState.future, description="Status of the task")
    start_date: date = Field(..., description="When the task begins")
    end_date: date = Field(..., description="When the task ends")
    
    # Optional dependency linking
    dependency_of: Optional[str] = Field(None, description="ID of a task that depends on this one (optional)")

    def to_mermaid_str(self) -> str:
        """Converts task to mermaid syntax line."""
        task_id = f"task_{abs(hash(self.label))}"
        
        # 1. Sanitize Label: Remove chars that might break Mermaid or look bad
        clean_label = self.label.replace(':', '-').replace(';', ' ').replace('"', '')
        
        # Logic update: If state is 'future', we output empty string for Mermaid styling
        state_str = f"{self.state.value}, " if self.state != TaskState.future else ""
        
        return f"{clean_label} : {state_str}{task_id}, {self.start_date}, {self.end_date}"

class GanttSection(BaseModel):
    """A grouping of tasks."""
    name: str
    tasks: List[GanttTask] = []

class GanttChartData(BaseModel):
    """
    The root object the AI should generate.
    """
    title: str = Field(..., description="Title of the Gantt Chart")
    sections: List[GanttSection]
    
    def generate_mermaid_code(self) -> str:
        """Compiles the Pydantic data into a standard Mermaid.js string."""
        
        # --- STYLING CONFIGURATION (THEME OVERRIDE) ---
        # Customizing the look to fit the Pixel/RPG Theme
        init_config = {
            "theme": "base",
            "themeVariables": {
                "primaryColor": "#f4e1d2",       # Soft Beige
                "primaryTextColor": "#4a4a4a",   # Dark Grey (Softer than black)
                "primaryBorderColor": "#8b5a2b", # Brown Border
                "lineColor": "#8b5a2b",          # Grid Lines
                "secondaryColor": "#e6ccb2",     # Alternating Background
                "tertiaryColor": "#fff",
                "fontFamily": '"Press Start 2P", monospace',
                "fontSize": "14px"
            },
            "gantt": {
                "barHeight": 50,        # Comfortable height
                "barGap": 10,           # Gap between bars
                "fontSize": 14,         # Readable font size
                "sectionFontSize": 16,  # Distinct section headers
                "axisFormat": "%b %y",  # Short axis (e.g., "Aug 25")
                "topPadding": 60,
                "gridLineStartPadding": 35,
                "numberSectionStyles": 3
            }
        }
        init_json = json.dumps(init_config)
        
        lines = []
        lines.append(f"%%{{init: {init_json}}}%%") # Directive must be first line
        lines.append("gantt")
        lines.append(f"    title {self.title}")
        lines.append("    dateFormat YYYY-MM-DD") # Format for parsing input dates
        lines.append("    axisFormat %Y-%m-%d")   # Default fallback
        
        for section in self.sections:
            lines.append(f"    section {section.name}")
            for task in section.tasks:
                lines.append(f"    {task.to_mermaid_str()}")
                
        return "\n".join(lines)

# ==========================================
# 2. OPENAI INTEGRATION
# ==========================================

def generate_gantt_from_text(user_description: str, api_key: str) -> GanttChartData:
    """
    Uses OpenAI to interpret the user's text description and generate 
    structured Gantt data adhering to the Pydantic model.
    """
    if not OPENAI_AVAILABLE:
        raise ImportError("OpenAI library is not installed. Please run `pip install openai`.")

    client = OpenAI(api_key=api_key)

    # We extract the schema from Pydantic to strictly guide the LLM
    schema_json = json.dumps(GanttChartData.model_json_schema(), indent=2)
    current_date = date.today().strftime("%Y-%m-%d")

    system_prompt = f"""
    You are a gant chart generation AI. Your task is to convert user text into a structured 
    and beautiful Gantt chart plan for real estate capital-raising.

    FOCUS:
    - The focus lise only on the capital-raising phase!
    - Break down the home-buying process into clear milestones and tasks.
    - Only include vital steps; avoid unnecessary details.
    - This should provide a rough roadmap not a detailed project plan.
    - Keep descriptions to keywords or very short phrases.

    CURRENT DATE: {current_date}

    LOGIC RULES:
    1. Future Dates Only: All dates must be in the future relative to {current_date}.
    2. Highlighting Strategy (State):
       - 'active': The immediate next step.
       - 'crit': High-stakes milestones (e.g., "Closing Day").
       - 'future': Standard steps.
    3. Tone: Professional and clear.
    
    OUTPUT FORMAT:
    You must output strictly valid JSON that matches the following Schema.
    
    SCHEMA:
    {schema_json}
    """

    print(f"Sending request to OpenAI with description: '{user_description[:50]}...'")

    completion = client.chat.completions.create(
        model="gpt-4o-mini", # Optimized model choice
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_description}
        ],
        response_format={"type": "json_object"},
        temperature=0.7,
    )

    raw_content = completion.choices[0].message.content
    
    try:
        return GanttChartData.model_validate_json(raw_content)
    except Exception as e:
        print("Error validating AI response:", e)
        print("Raw response:", raw_content)
        raise e


# ==========================================
# 3. EXECUTION
# ==========================================

if __name__ == "__main__":
    # Load environment variables from .env file
    load_dotenv()
    
    api_key = os.environ.get("OPENAI_API_KEY")
    
    if not api_key:
        print("Error: OPENAI_API_KEY not found. Please check your .env file.")
    else:
        print("API Key found. Running integration test...")
        
        user_plan_text = """
        I have saved 50k already. I want to buy a house in about 6 months. 
        I need to get pre-approved first, then spend 2 months looking, 
        and I hope to close by winter.
        """
        
        try:
            # 1. Generate Data
            chart_data = generate_gantt_from_text(user_plan_text, api_key)
            
            # 2. Convert to Mermaid Syntax
            mermaid_code = chart_data.generate_mermaid_code()
            
            # 3. Output
            print("\n--- JSON PAYLOAD FOR FRONTEND ---")
            print(chart_data.model_dump_json(indent=2))
            
            print("\n--- GENERATED MERMAID CODE ---")
            print(mermaid_code)
            
        except Exception as e:
            print(f"Test failed: {e}")