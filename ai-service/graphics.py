import textwrap
from typing import List, Optional
from datetime import date, timedelta
from enum import Enum
from pydantic import BaseModel, Field

# ==========================================
# 1. ENUMS & PYDANTIC MODELS (The AI Interface)
# ==========================================

class TaskState(str, Enum):
    """
    The state of a task, used by the AI to decide highlighting.
    In a future plan:
    - 'active': The immediate next step to focus on.
    - 'crit': A critical milestone that cannot be missed.
    - 'done': (Less common in future plans) Already completed prep work.
    - 'future': Standard steps in the plan.
    """
    active = "active" # Highlight: Immediate focus
    done = "done"     # Highlight: Completed
    crit = "crit"     # Highlight: Critical Path/Milestone
    future = ""       # Default: Standard Future Task

class GanttTask(BaseModel):
    """
    Represents a single milestone or task within the chart.
    AI should populate these fields based on the specific user's plan.
    """
    label: str = Field(..., description="The display name of the task (e.g., 'Save Down Payment')")
    state: TaskState = Field(TaskState.future, description="Highlighting status determined by AI")
    start_date: date = Field(..., description="When the task begins")
    end_date: date = Field(..., description="When the task ends")
    
    # Optional dependency linking
    dependency_of: Optional[str] = Field(None, description="ID of a task that depends on this one (optional)")

    def to_mermaid_str(self) -> str:
        """Converts task to mermaid syntax line."""
        # Format: Label : [state], [id], start, end
        # We generate a simple ID based on the label hash to avoid collision logic for this demo
        task_id = f"task_{abs(hash(self.label))}"
        
        state_str = f"{self.state.value}, " if self.state != TaskState.future else ""
        
        # Mermaid format: Label : criteria, id, start, end
        return f"{self.label} : {state_str}{task_id}, {self.start_date}, {self.end_date}"

class GanttSection(BaseModel):
    """A grouping of tasks (e.g., 'Financial Prep', 'House Hunting')."""
    name: str
    tasks: List[GanttTask] = []

class GanttChartData(BaseModel):
    """
    The root object the AI should generate.
    """
    title: str = Field(..., description="Title of the Gantt Chart")
    sections: List[GanttSection]
    
    def generate_mermaid_code(self) -> str:
        """Compiles the Pydantic data into a Mermaid.js string."""
        lines = ["gantt"]
        lines.append(f"    title {self.title}")
        lines.append("    dateFormat YYYY-MM-DD")
        lines.append("    axisFormat %Y-%m-%d")
        lines.append("    todayMarker off") # Cleaner pixel look
        
        for section in self.sections:
            lines.append(f"    section {section.name}")
            for task in section.tasks:
                lines.append(f"    {task.to_mermaid_str()}")
                
        return "\n".join(lines)

# ==========================================
# 2. PIXEL ART CSS GENERATOR
# ==========================================

def get_pixel_art_css() -> str:
    """
    Returns the CSS required to override Mermaid's default vector look
    and turn it into a retro 'Press Start 2P' pixel art style.
    """
    font_url = "https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap"
    
    # Note: Mermaid classes are specific. We target them to remove rounding
    # and enforce the pixel font.
    return f"""
    <style>
        @import url('{font_url}');

        /* Container Font */
        .mermaid {{
            font-family: 'Press Start 2P', cursive !important;
            letter-spacing: 0px; 
        }}

        /* Grid & Lines - crisp, no anti-aliasing */
        .grid .tick line {{
            stroke: #333 !important;
            stroke-width: 2px !important;
            shape-rendering: crispEdges !important;
        }}
        
        .grid .grid-row {{
            stroke: #eee !important;
            stroke-width: 2px !important;
            shape-rendering: crispEdges !important;
        }}

        /* Task Bars - Boxy, no rounded corners */
        .task {{
            stroke-width: 2px !important;
            stroke: #000 !important;
            shape-rendering: crispEdges !important;
            rx: 0 !important; /* Remove SVG rounded corners */
            ry: 0 !important;
        }}

        /* Specific colors for states to look "Retro" */
        .taskText {{
            font-family: 'Press Start 2P', cursive !important;
            fill: #000 !important;
            font-size: 10px !important; 
        }}
        
        .taskTextOutsideRight, .taskTextOutsideLeft {{
            font-family: 'Press Start 2P', cursive !important;
            font-size: 10px !important;
            fill: #000 !important;
        }}

        /* Title and Axis */
        .titleText {{
            font-family: 'Press Start 2P', cursive !important;
            fill: #000 !important;
            font-weight: bold;
        }}
        
        .tick text {{
            font-family: 'Press Start 2P', cursive !important;
            font-size: 8px !important;
        }}

        /* Section Headers */
        .sectionTitle {{
            font-family: 'Press Start 2P', cursive !important;
            font-size: 12px !important;
            font-weight: bold !important;
            fill: #333 !important;
        }}
        
        /* Critical Tasks - Retro Red */
        .task.crit {{
            fill: #ff5555 !important;
            stroke: #550000 !important;
        }}
        
        /* Done Tasks - Retro Green */
        .task.done {{
            fill: #55ff55 !important;
            stroke: #005500 !important;
        }}

        /* Active Tasks - Retro Blue */
        .task.active {{
            fill: #5555ff !important;
            stroke: #000055 !important;
        }}
    </style>
    """

# ==========================================
# 3. SIMULATION & EXECUTION
# ==========================================

def mock_ai_generation() -> GanttChartData:
    """
    Simulates the AI generating a 'House Buying Plan'.
    All dates are set in the future relative to today.
    """
    today = date.today()
    
    # Helper to make dates easier to read in the mock
    d = lambda days: today + timedelta(days=days)
    
    return GanttChartData(
        title="Strategic House Acquisition Plan",
        sections=[
            GanttSection(
                name="Financial Prep",
                tasks=[
                    GanttTask(
                        label="Audit Finances", 
                        state=TaskState.active, # The immediate first step
                        start_date=d(0), 
                        end_date=d(7)
                    ),
                    GanttTask(
                        label="Save Down Payment", 
                        state=TaskState.future, 
                        start_date=d(7), 
                        end_date=d(90)
                    ),
                    GanttTask(
                        label="Get Pre-Approved", 
                        state=TaskState.crit, # Critical milestone
                        start_date=d(90), 
                        end_date=d(104)
                    ),
                ]
            ),
            GanttSection(
                name="The Hunt",
                tasks=[
                    GanttTask(
                        label="Hire Agent", 
                        state=TaskState.future, 
                        start_date=d(105), 
                        end_date=d(112)
                    ),
                    GanttTask(
                        label="View Properties", 
                        state=TaskState.future, 
                        start_date=d(112), 
                        end_date=d(142)
                    ),
                ]
            ),
            GanttSection(
                name="Closing",
                tasks=[
                    GanttTask(
                        label="Submit Offer", 
                        state=TaskState.crit, # Critical moment
                        start_date=d(143), 
                        end_date=d(145)
                    ),
                    GanttTask(
                        label="Inspection", 
                        state=TaskState.future, 
                        start_date=d(146), 
                        end_date=d(156)
                    ),
                    GanttTask(
                        label="Final Signature", 
                        state=TaskState.crit, 
                        start_date=d(160), 
                        end_date=d(161)
                    ),
                ]
            )
        ]
    )

if __name__ == "__main__":
    # 1. AI generates the data structure
    chart_data = mock_ai_generation()
    
    # 2. Convert to Mermaid Syntax
    mermaid_code = chart_data.generate_mermaid_code()
    
    # 3. Get the Pixel Art CSS
    css_styles = get_pixel_art_css()
    
    # 4. Output for the "Other Module"
    print("--- JSON PAYLOAD FOR FRONTEND ---")
    print(chart_data.model_dump_json(indent=2))
    
    print("\n--- GENERATED MERMAID CODE ---")
    print(mermaid_code)
    
    print("\n--- REQUIRED CSS ---")
    # Printing first few lines just to show it exists
    print(css_styles[:150] + "...")