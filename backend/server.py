from fastapi import FastAPI, APIRouter, HTTPException, BackgroundTasks
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, validator
from typing import List, Dict, Any, Optional, Union
import uuid
from datetime import datetime, timezone
import io
import asyncio

# PDF Generation imports
from reportlab.lib.pagesizes import letter, A4
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT, TA_RIGHT

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI(
    title="Resolve Tech Solutions - Managed Services Cost Estimator",
    description="Professional cost estimation and SOW generation for managed IT services",
    version="1.0.0"
)

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Pydantic Models
class ERPService(BaseModel):
    name: str = Field(..., description="ERP system name (SAP, Oracle, Workday, Salesforce, etc.)")
    type: str = Field(..., description="ERP type category")
    vm_count: int = Field(default=1, ge=1, le=100, description="Number of VMs to manage")
    support_level: str = Field(default="shared", description="Support model: shared, dedicated, hybrid")

class DeliverableItem(BaseModel):
    name: str = Field(..., description="Deliverable name")
    description: str = Field(..., description="Detailed description")
    timeline: str = Field(..., description="Delivery timeline")
    cost: float = Field(..., ge=0, description="Cost in USD")

class ServiceComponent(BaseModel):
    component_type: str = Field(..., description="Service component type")
    component_name: str = Field(..., description="Component name")
    quantity: int = Field(default=1, ge=0, description="Quantity")
    unit_cost: float = Field(..., ge=0, description="Unit cost per month")
    total_cost: float = Field(default=0, description="Total monthly cost")

class PhaseImplementation(BaseModel):
    phase_name: str = Field(..., description="Phase name")
    duration: str = Field(..., description="Phase duration")
    monthly_cost: float = Field(default=0, description="Monthly recurring cost")
    implementation_cost: float = Field(default=0, description="One-time implementation cost")
    description: str = Field(..., description="Phase description")
    scope_items: List[str] = Field(default=[], description="Scope items for this phase")
    exit_criteria: List[str] = Field(default=[], description="Exit criteria")
    on_premise_services: List[ServiceComponent] = Field(default=[], description="On-premise infrastructure")
    cloud_services: List[ServiceComponent] = Field(default=[], description="Cloud infrastructure")
    erp_services: List[ERPService] = Field(default=[], description="ERP-specific services")

class CompanyInfo(BaseModel):
    company_name: str = Field(default="Resolve Tech Solutions", description="Service provider company")
    client_name: str = Field(..., description="Client company name")
    client_contact: str = Field(..., description="Client contact person")
    client_email: str = Field(..., description="Client email")
    client_phone: str = Field(..., description="Client phone")
    client_industry: str = Field(..., description="Client industry")
    document_type: str = Field(default="Statement of Work", description="Document type")

class SOWRequest(BaseModel):
    project_title: str = Field(..., description="Project title")
    executive_summary: str = Field(..., description="Executive summary")
    project_overview: str = Field(..., description="Project overview description")
    current_state: str = Field(..., description="Current state summary")
    phases: List[PhaseImplementation] = Field(..., min_items=1, description="Implementation phases")
    terms_conditions: List[str] = Field(default=[], description="Terms and conditions")
    assumptions: List[str] = Field(default=[], description="Project assumptions")
    out_of_scope: List[str] = Field(default=[], description="Out of scope items")
    company_info: CompanyInfo = Field(..., description="Company and client information")
    
    @validator('phases')
    def calculate_phase_totals(cls, phases):
        for phase in phases:
            # Calculate monthly totals
            on_prem_total = sum(comp.quantity * comp.unit_cost for comp in phase.on_premise_services)
            cloud_total = sum(comp.quantity * comp.unit_cost for comp in phase.cloud_services)
            erp_total = sum(erp.vm_count * 300 for erp in phase.erp_services)  # Base ERP cost
            phase.monthly_cost = on_prem_total + cloud_total + erp_total
            
            # Set total cost for components
            for comp in phase.on_premise_services + phase.cloud_services:
                comp.total_cost = comp.quantity * comp.unit_cost
        return phases

class UnitCostItem(BaseModel):
    category: str = Field(..., description="Cost category")
    component: str = Field(..., description="Component name") 
    unit: str = Field(..., description="Unit of measurement")
    monthly_rate: float = Field(..., ge=0, description="Monthly rate")

class SOWResponse(BaseModel):
    sow_id: str = Field(..., description="Generated SOW ID")
    created_at: datetime = Field(..., description="Creation timestamp")
    total_phases: int = Field(..., description="Number of phases")
    total_monthly_cost: float = Field(..., description="Total monthly cost (final phase)")
    total_implementation_cost: float = Field(..., description="Total implementation investment")
    download_url: str = Field(..., description="PDF download URL")

# Default unit costs (reference data from PDF)
DEFAULT_UNIT_COSTS = [
    # On-Premise Infrastructure
    UnitCostItem(category="On-Premise", component="Server Management", unit="per server", monthly_rate=180.0),
    UnitCostItem(category="On-Premise", component="Endpoint Management", unit="per endpoint", monthly_rate=55.0),
    UnitCostItem(category="On-Premise", component="User Support", unit="per user", monthly_rate=25.0),
    UnitCostItem(category="On-Premise", component="Network Device Management", unit="per device", monthly_rate=150.0),
    UnitCostItem(category="On-Premise", component="Security Monitoring", unit="per deployment", monthly_rate=2500.0),
    UnitCostItem(category="On-Premise", component="Backup Storage", unit="per GB", monthly_rate=2.0),
    UnitCostItem(category="On-Premise", component="On-site Support", unit="per hour", monthly_rate=70.0),
    UnitCostItem(category="On-Premise", component="Printer Management", unit="per printer", monthly_rate=35.0),
    UnitCostItem(category="On-Premise", component="Database Management", unit="per database", monthly_rate=300.0),
    UnitCostItem(category="On-Premise", component="Application Management", unit="per application", monthly_rate=250.0),
    
    # Cloud Infrastructure
    UnitCostItem(category="Cloud", component="Cloud Workload Management", unit="per workload", monthly_rate=60.0),
    UnitCostItem(category="Cloud", component="Cloud Storage Management", unit="per GB", monthly_rate=2.0),
    UnitCostItem(category="Cloud", component="Cloud Database Management", unit="per database", monthly_rate=180.0),
    UnitCostItem(category="Cloud", component="Cloud Application Management", unit="per application", monthly_rate=120.0),
    UnitCostItem(category="Cloud", component="Cloud Security Services", unit="per deployment", monthly_rate=1200.0),
    UnitCostItem(category="Cloud", component="Cloud Backup & DR", unit="per service", monthly_rate=800.0),
    UnitCostItem(category="Cloud", component="Cloud Networking", unit="per service", monthly_rate=500.0),
    UnitCostItem(category="Cloud", component="Cloud Monitoring", unit="per service", monthly_rate=400.0),
    UnitCostItem(category="Cloud", component="Data Transfer", unit="per GB", monthly_rate=1.0),
    UnitCostItem(category="Cloud", component="Cloud Support", unit="per hour", monthly_rate=85.0),
    
    # ERP Services
    UnitCostItem(category="ERP", component="SAP Managed Services", unit="per VM/shared", monthly_rate=500.0),
    UnitCostItem(category="ERP", component="Oracle Managed Services", unit="per VM/shared", monthly_rate=450.0),
    UnitCostItem(category="ERP", component="Workday Support Services", unit="per VM/shared", monthly_rate=350.0),
    UnitCostItem(category="ERP", component="Salesforce Administration", unit="per VM/shared", monthly_rate=300.0),
    UnitCostItem(category="ERP", component="Microsoft Dynamics", unit="per VM/shared", monthly_rate=400.0),
    UnitCostItem(category="ERP", component="NetSuite Administration", unit="per VM/shared", monthly_rate=325.0),
]

# Business Document Generator Class
class BusinessDocumentGenerator:
    def __init__(self):
        self.styles = getSampleStyleSheet()
        self.setup_custom_styles()
    
    def setup_custom_styles(self):
        """Initialize custom paragraph styles for business documents."""
        # Company header style
        self.styles.add(ParagraphStyle(
            name='CompanyHeader',
            parent=self.styles['Title'],
            fontSize=24,
            spaceAfter=30,
            alignment=TA_CENTER,
            textColor=colors.HexColor('#2E5266')
        ))
        
        # Section header style
        self.styles.add(ParagraphStyle(
            name='SectionHeader',
            parent=self.styles['Heading1'],
            fontSize=16,
            spaceBefore=20,
            spaceAfter=12,
            textColor=colors.HexColor('#2E5266'),
            borderWidth=1,
            borderColor=colors.HexColor('#2E5266'),
            borderPadding=5
        ))
        
        # Business content style
        self.styles.add(ParagraphStyle(
            name='BusinessBody',
            parent=self.styles['Normal'],
            fontSize=11,
            spaceAfter=12,
            alignment=TA_JUSTIFY,
            firstLineIndent=0
        ))
    
    def create_phase_table(self, phase: PhaseImplementation) -> Table:
        """Generate a formatted table for phase details and costs."""
        table_data = [
            ['Service Component', 'Quantity', 'Unit Cost', 'Total Cost'],
        ]
        
        # Add on-premise services
        if phase.on_premise_services:
            table_data.append(['ON-PREMISE INFRASTRUCTURE', '', '', ''])
            for service in phase.on_premise_services:
                table_data.append([
                    service.component_name,
                    str(service.quantity),
                    f"${service.unit_cost:.2f}",
                    f"${service.total_cost:.2f}"
                ])
        
        # Add cloud services
        if phase.cloud_services:
            table_data.append(['CLOUD INFRASTRUCTURE', '', '', ''])
            for service in phase.cloud_services:
                table_data.append([
                    service.component_name,
                    str(service.quantity),
                    f"${service.unit_cost:.2f}",
                    f"${service.total_cost:.2f}"
                ])
        
        # Add ERP services
        if phase.erp_services:
            table_data.append(['ERP MANAGED SERVICES', '', '', ''])
            for erp in phase.erp_services:
                table_data.append([
                    f"{erp.name} ({erp.support_level})",
                    f"{erp.vm_count} VMs",
                    "$500.00",
                    f"${erp.vm_count * 500:.2f}"
                ])
        
        # Add total row
        table_data.append(['', '', 'Monthly Total:', f"${phase.monthly_cost:.2f}"])
        
        table = Table(table_data, colWidths=[2.5*inch, 1*inch, 1.2*inch, 1.2*inch])
        
        # Apply table styling
        table_style = TableStyle([
            # Header row styling
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#2E5266')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, 0), 12),
            
            # Content styling
            ('FONTNAME', (0, 1), (-1, -2), 'Helvetica'),
            ('FONTSIZE', (0, 1), (-1, -2), 10),
            ('ALIGN', (0, 1), (0, -2), 'LEFT'),
            ('ALIGN', (-1, 1), (-1, -1), 'RIGHT'),
            
            # Grid and borders
            ('GRID', (0, 0), (-1, -1), 1, colors.black),
            ('LINEBELOW', (0, 0), (-1, 0), 2, colors.HexColor('#2E5266')),
            
            # Total row emphasis
            ('BACKGROUND', (0, -1), (-1, -1), colors.HexColor('#F0F0F0')),
            ('FONTNAME', (0, -1), (-1, -1), 'Helvetica-Bold'),
            ('LINEABOVE', (0, -1), (-1, -1), 2, colors.black),
        ])
        
        table.setStyle(table_style)
        return table
    
    async def generate_sow_document(self, sow_data: Dict[str, Any]) -> bytes:
        """Generate a complete Statement of Work document."""
        buffer = io.BytesIO()
        doc = SimpleDocTemplate(
            buffer,
            pagesize=letter,
            rightMargin=72,
            leftMargin=72,
            topMargin=100,
            bottomMargin=72,
            title=sow_data.get('project_title', 'Statement of Work')
        )
        
        story = []
        
        # Document header
        story.append(Paragraph('RESOLVE TECH SOLUTIONS', self.styles['CompanyHeader']))
        story.append(Paragraph('Statement of Work', self.styles['CompanyHeader']))
        story.append(Spacer(1, 20))
        
        # Client and project information
        company_info = sow_data.get('company_info', {})
        story.append(Paragraph('Project Information', self.styles['SectionHeader']))
        story.append(Paragraph(f"<b>Project Title:</b> {sow_data.get('project_title', '')}", self.styles['BusinessBody']))
        story.append(Paragraph(f"<b>Client:</b> {company_info.get('client_name', '')}", self.styles['BusinessBody']))
        story.append(Paragraph(f"<b>Contact:</b> {company_info.get('client_contact', '')} ({company_info.get('client_email', '')})", self.styles['BusinessBody']))
        story.append(Paragraph(f"<b>Industry:</b> {company_info.get('client_industry', '')}", self.styles['BusinessBody']))
        story.append(Paragraph(f"<b>Date:</b> {datetime.now(timezone.utc).strftime('%B %d, %Y')}", self.styles['BusinessBody']))
        story.append(Spacer(1, 12))
        
        # Executive summary
        story.append(Paragraph('Executive Summary', self.styles['SectionHeader']))
        story.append(Paragraph(sow_data.get('executive_summary', ''), self.styles['BusinessBody']))
        story.append(Spacer(1, 12))
        
        # Project overview
        story.append(Paragraph('Project Overview', self.styles['SectionHeader']))
        story.append(Paragraph(sow_data.get('project_overview', ''), self.styles['BusinessBody']))
        story.append(Spacer(1, 12))
        
        # Current state
        story.append(Paragraph('Current State Assessment', self.styles['SectionHeader']))
        story.append(Paragraph(sow_data.get('current_state', ''), self.styles['BusinessBody']))
        story.append(Spacer(1, 12))
        
        # Implementation phases
        story.append(Paragraph('Implementation Plan', self.styles['SectionHeader']))
        
        phases = sow_data.get('phases', [])
        for i, phase in enumerate(phases, 1):
            story.append(Paragraph(f"Phase {i}: {phase.get('phase_name', '')}", self.styles['Heading2']))
            story.append(Paragraph(f"<b>Duration:</b> {phase.get('duration', '')}", self.styles['BusinessBody']))
            story.append(Paragraph(f"<b>Description:</b> {phase.get('description', '')}", self.styles['BusinessBody']))
            
            # Phase cost table
            if phase.get('on_premise_services') or phase.get('cloud_services') or phase.get('erp_services'):
                phase_obj = PhaseImplementation(**phase)
                story.append(self.create_phase_table(phase_obj))
            
            story.append(Paragraph(f"<b>Implementation Investment:</b> ${phase.get('implementation_cost', 0):.2f}", self.styles['BusinessBody']))
            story.append(Spacer(1, 15))
        
        # Terms and conditions
        if sow_data.get('terms_conditions'):
            story.append(Paragraph('Terms & Conditions', self.styles['SectionHeader']))
            for term in sow_data.get('terms_conditions', []):
                story.append(Paragraph(f"• {term}", self.styles['BusinessBody']))
            story.append(Spacer(1, 12))
        
        # Assumptions
        if sow_data.get('assumptions'):
            story.append(Paragraph('Assumptions', self.styles['SectionHeader']))
            for assumption in sow_data.get('assumptions', []):
                story.append(Paragraph(f"• {assumption}", self.styles['BusinessBody']))
            story.append(Spacer(1, 12))
        
        # Out of scope
        if sow_data.get('out_of_scope'):
            story.append(Paragraph('Out of Scope', self.styles['SectionHeader']))
            for item in sow_data.get('out_of_scope', []):
                story.append(Paragraph(f"• {item}", self.styles['BusinessBody']))
        
        # Build the document
        doc.build(story)
        buffer.seek(0)
        return buffer.getvalue()

# Initialize PDF generator
pdf_generator = BusinessDocumentGenerator()

# In-memory storage for generated SOWs (use proper database in production)
sow_cache: Dict[str, bytes] = {}

# API Endpoints
@api_router.get("/")
async def root():
    return {"message": "Resolve Tech Solutions - Managed Services Cost Estimator"}

@api_router.get("/unit-costs", response_model=List[UnitCostItem])
async def get_unit_costs():
    """Get default unit costs for services."""
    return DEFAULT_UNIT_COSTS

@api_router.get("/erp-systems")
async def get_erp_systems():
    """Get available ERP systems and their configurations."""
    return {
        "erp_systems": [
            {"name": "SAP", "type": "Enterprise ERP", "base_cost": 500},
            {"name": "Oracle ERP Cloud", "type": "Cloud ERP", "base_cost": 450},
            {"name": "Workday", "type": "HR & Finance", "base_cost": 350},
            {"name": "Salesforce", "type": "CRM Platform", "base_cost": 300},
            {"name": "Microsoft Dynamics 365", "type": "Business Applications", "base_cost": 400},
            {"name": "NetSuite", "type": "Cloud Business Suite", "base_cost": 325},
            {"name": "ServiceNow", "type": "IT Service Management", "base_cost": 375},
            {"name": "PeopleSoft", "type": "HR Management", "base_cost": 425}
        ],
        "support_models": ["shared", "dedicated", "hybrid"]
    }

@api_router.post("/generate-sow", response_model=SOWResponse)
async def generate_sow(sow_request: SOWRequest, background_tasks: BackgroundTasks):
    """Generate Statement of Work document with cost calculations."""
    try:
        # Generate unique SOW ID
        sow_id = f"sow_{uuid.uuid4().hex[:12]}"
        
        # Calculate totals
        total_implementation = sum(phase.implementation_cost for phase in sow_request.phases)
        final_monthly = sow_request.phases[-1].monthly_cost if sow_request.phases else 0
        
        # Generate PDF document
        pdf_data = await pdf_generator.generate_sow_document(sow_request.dict())
        
        # Cache the generated document
        sow_cache[sow_id] = pdf_data
        
        # Store SOW data in database
        sow_document = {
            "sow_id": sow_id,
            "created_at": datetime.now(timezone.utc),
            "project_title": sow_request.project_title,
            "client_name": sow_request.company_info.client_name,
            "total_phases": len(sow_request.phases),
            "total_monthly_cost": final_monthly,
            "total_implementation_cost": total_implementation,
            "sow_data": sow_request.dict()
        }
        
        await db.sows.insert_one(sow_document)
        
        return SOWResponse(
            sow_id=sow_id,
            created_at=datetime.now(timezone.utc),
            total_phases=len(sow_request.phases),
            total_monthly_cost=final_monthly,
            total_implementation_cost=total_implementation,
            download_url=f"/api/download-sow/{sow_id}"
        )
        
    except Exception as e:
        logging.error(f"SOW generation error: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to generate SOW: {str(e)}")

@api_router.get("/download-sow/{sow_id}")
async def download_sow(sow_id: str):
    """Download generated SOW PDF document."""
    if sow_id not in sow_cache:
        raise HTTPException(status_code=404, detail="SOW document not found")
    
    pdf_data = sow_cache[sow_id]
    
    def iterfile():
        yield pdf_data
    
    return StreamingResponse(
        iterfile(),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"attachment; filename=SOW_{sow_id}.pdf",
            "Content-Length": str(len(pdf_data))
        }
    )

@api_router.get("/sow-history")
async def get_sow_history():
    """Get history of generated SOWs."""
    try:
        sows = await db.sows.find({}, {"_id": 0}).sort("created_at", -1).limit(20).to_list(20)
        return sows
    except Exception as e:
        logger.error(f"Error fetching SOW history: {e}")
        return []

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()