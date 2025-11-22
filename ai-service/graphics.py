from datetime import date
from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, Field, field_validator

# ==========================================
# 1. Configuration & Data Structure
# ==========================================

class PhaseCategory(str, Enum):
    EDUCATION = "EDUCATION"
    SAVINGS = "SAVINGS"
    INVESTMENT = "INVESTMENT"
    HUNTING = "HUNTING"
    CLOSING = "CLOSING"

class TimelinePhase(BaseModel):
    label: str = Field(..., description="Short display title, e.g. 'Finish Masters'")
    category: PhaseCategory = Field(..., description="The semantic type")
    start_date: date
    end_date: date
    description: Optional[str] = Field(None, description="Context")

    @field_validator('end_date')
    def check_dates(cls, v, values):
        if 'start_date' in values.data and v < values.data['start_date']:
            raise ValueError('end_date must be after start_date')
        return v

class FinancialPlan(BaseModel):
    user_id: str
    plan_title: str
    phases: List[TimelinePhase]

# ==========================================
# 2. The Text Generator (Replaces Image Logic)
# ==========================================

class MermaidGenerator:
    """
    Converts the FinancialPlan object into a Mermaid.js Gantt chart string.
    Includes an option for Pixel Art styling.
    """
    
    def generate_script(self, plan: FinancialPlan, pixel_style: bool = True) -> str:
        script_lines = []
        
        # 1. Pixel Art Theme Injection
        # Mermaid allows configuring the theme via a directive at the start.
        if pixel_style:
            script_lines.append("%%{")
            script_lines.append("  init: {")
            script_lines.append("    'fontFamily': '\"Courier New\", Courier, monospace',") # Crucial for pixel look
            script_lines.append("    'theme': 'base',")
            script_lines.append("    'themeVariables': {")
            script_lines.append("      'primaryColor': '#ffcc00',")       # Retro Yellow
            script_lines.append("      'primaryTextColor': '#000000',")
            script_lines.append("      'primaryBorderColor': '#000000',") # Solid black borders
            script_lines.append("      'secondaryColor': '#00ccff',")     # Retro Cyan
            script_lines.append("      'secondaryBorderColor': '#000000',")
            script_lines.append("      'tertiaryColor': '#ff6666',")      # Retro Red
            script_lines.append("      'tertiaryBorderColor': '#000000',")
            script_lines.append("      'taskBorderColor': '#000000',")    # The 'Outline' look
            script_lines.append("      'titleColor': '#333333',")
            script_lines.append("      'sectionBkgColor': '#ffffff',")
            script_lines.append("      'excludeDays': []")
            script_lines.append("    }")
            script_lines.append("  }")
            script_lines.append("}%%")

        # 2. Standard Header
        script_lines.append("gantt")
        script_lines.append(f"    title {plan.plan_title}")
        script_lines.append("    dateFormat YYYY-MM-DD")
        script_lines.append("    axisFormat %Y")
        script_lines.append("    tickInterval 1year")
        script_lines.append("") # Spacer

        # 3. Group phases by Category to create "Swimlanes"
        grouped_phases = {cat: [] for cat in PhaseCategory}
        for phase in plan.phases:
            grouped_phases[phase.category].append(phase)

        # 4. Build Sections
        for category, phases in grouped_phases.items():
            if not phases:
                continue
            
            # Semantic headers
            display_name = category.value.title() 
            script_lines.append(f"    section {display_name}")
            
            for phase in phases:
                # Color logic: Active vs Critical
                tag = "active"
                if category == PhaseCategory.CLOSING:
                    tag = "crit" 
                
                safe_label = phase.label.replace(":", "-")
                line = f"    {safe_label} : {tag}, {phase.start_date}, {phase.end_date}"
                script_lines.append(line)

        return "\n".join(script_lines)

# ==========================================
# 3. Example Usage
# ==========================================
if __name__ == "__main__":
    # Simulate AI Output
    mock_ai_data = {
        "user_id": "u1",
        "plan_title": "RETRO QUEST: HOUSE HUNT",
        "phases": [
            {
                "label": "Grind Levels (Masters)",
                "category": "EDUCATION",
                "start_date": "2024-01-01",
                "end_date": "2025-06-01"
            },
            {
                "label": "Loot Hoarding (Savings)",
                "category": "SAVINGS",
                "start_date": "2025-06-02",
                "end_date": "2027-01-01"
            },
            {
                "label": "Dungeon Search (Hunting)",
                "category": "HUNTING",
                "start_date": "2027-01-02",
                "end_date": "2027-04-01"
            },
            {
                "label": "Boss Fight (Closing)",
                "category": "CLOSING",
                "start_date": "2027-04-02",
                "end_date": "2027-05-01"
            }
        ]
    }

    plan = FinancialPlan(**mock_ai_data)
    generator = MermaidGenerator()
    
    # Enable pixel_style to get the retro configuration
    mermaid_script = generator.generate_script(plan, pixel_style=True)

    print("--- Generated Pixel-Art Mermaid Script ---")
    print(mermaid_script)