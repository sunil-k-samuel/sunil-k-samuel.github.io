import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, useNavigate } from 'react-router-dom';
import axios from 'axios';
import './App.css';

// UI Components
import { Button } from './components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './components/ui/card';
import { Input } from './components/ui/input';
import { Label } from './components/ui/label';
import { Textarea } from './components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/ui/tabs';
import { Badge } from './components/ui/badge';
import { Separator } from './components/ui/separator';
import { Alert, AlertDescription } from './components/ui/alert';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from './components/ui/dialog';
import { toast } from 'sonner';
import { Toaster } from './components/ui/sonner';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// Main Cost Estimator Component
const CostEstimator = () => {
  const [currentStep, setCurrentStep] = useState(0);
  const [formData, setFormData] = useState({
    project_title: '',
    executive_summary: '',
    project_overview: '',
    current_state: '',
    company_info: {
      client_name: '',
      client_contact: '',
      client_email: '',
      client_phone: '',
      client_industry: ''
    },
    phases: [
      {
        phase_name: 'Stabilization',
        duration: '0-3 months',
        description: '',
        implementation_cost: 0,
        scope_items: [],
        exit_criteria: [],
        on_premise_services: [],
        cloud_services: [],
        erp_services: []
      }
    ],
    terms_conditions: [],
    assumptions: [],
    out_of_scope: []
  });
  
  const [unitCosts, setUnitCosts] = useState([]);
  const [erpSystems, setErpSystems] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [generatedSOW, setGeneratedSOW] = useState(null);

  useEffect(() => {
    loadUnitCosts();
    loadErpSystems();
  }, []);

  const loadUnitCosts = async () => {
    try {
      const response = await axios.get(`${API}/unit-costs`);
      setUnitCosts(response.data);
    } catch (error) {
      toast.error('Failed to load unit costs');
    }
  };

  const loadErpSystems = async () => {
    try {
      const response = await axios.get(`${API}/erp-systems`);
      setErpSystems(response.data);
    } catch (error) {
      toast.error('Failed to load ERP systems');
    }
  };

  const updateFormData = (path, value) => {
    const keys = path.split('.');
    const newData = { ...formData };
    let current = newData;
    
    for (let i = 0; i < keys.length - 1; i++) {
      current[keys[i]] = { ...current[keys[i]] };
      current = current[keys[i]];
    }
    
    current[keys[keys.length - 1]] = value;
    setFormData(newData);
  };

  const addPhase = () => {
    const newPhase = {
      phase_name: `Phase ${formData.phases.length + 1}`,
      duration: '',
      description: '',
      implementation_cost: 0,
      scope_items: [],
      exit_criteria: [],
      on_premise_services: [],
      cloud_services: [],
      erp_services: []
    };
    
    setFormData(prev => ({
      ...prev,
      phases: [...prev.phases, newPhase]
    }));
  };

  const addServiceComponent = (phaseIndex, serviceType) => {
    const newService = {
      component_type: serviceType,
      component_name: '',
      quantity: 1,
      unit_cost: 0,
      total_cost: 0
    };
    
    const newPhases = [...formData.phases];
    if (serviceType === 'on_premise') {
      newPhases[phaseIndex].on_premise_services.push(newService);
    } else {
      newPhases[phaseIndex].cloud_services.push(newService);
    }
    
    setFormData(prev => ({
      ...prev,
      phases: newPhases
    }));
  };

  const addErpService = (phaseIndex) => {
    const newErp = {
      name: '',
      type: '',
      vm_count: 1,
      support_level: 'shared'
    };
    
    const newPhases = [...formData.phases];
    newPhases[phaseIndex].erp_services.push(newErp);
    
    setFormData(prev => ({
      ...prev,
      phases: newPhases
    }));
  };

  const generateSOW = async () => {
    setGenerating(true);
    try {
      const response = await axios.post(`${API}/generate-sow`, formData);
      setGeneratedSOW(response.data);
      toast.success('SOW generated successfully!');
      setCurrentStep(4); // Move to results step
    } catch (error) {
      toast.error('Failed to generate SOW: ' + (error.response?.data?.detail || error.message));
    } finally {
      setGenerating(false);
    }
  };

  const downloadSOW = () => {
    if (generatedSOW) {
      window.open(`${BACKEND_URL}${generatedSOW.download_url}`, '_blank');
    }
  };

  const steps = ['Project Info', 'Current State', 'Implementation Phases', 'Terms & Conditions', 'Generate SOW'];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50">
      <Toaster />
      
      {/* Header */}
      <div className="bg-white border-b border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-slate-900">Resolve Tech Solutions</h1>
              <p className="text-slate-600 mt-1">Managed Services Cost Estimator & SOW Generator</p>
            </div>
            <div className="text-right">
              <Badge variant="secondary" className="text-sm">Professional Edition</Badge>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Progress Steps */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            {steps.map((step, index) => (
              <div key={index} className="flex items-center">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium
                  ${index <= currentStep ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
                  {index + 1}
                </div>
                <span className={`ml-2 text-sm font-medium ${index <= currentStep ? 'text-blue-600' : 'text-slate-600'}`}>
                  {step}
                </span>
                {index < steps.length - 1 && (
                  <div className={`mx-4 h-0.5 w-16 ${index < currentStep ? 'bg-blue-600' : 'bg-slate-200'}`} />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Step Content */}
        <Card className="min-h-[600px]">
          <CardContent className="p-8">
            {/* Step 0: Project Information */}
            {currentStep === 0 && (
              <div className="space-y-6">
                <div className="text-center mb-8">
                  <h2 className="text-2xl font-semibold text-slate-900 mb-2">Project Information</h2>
                  <p className="text-slate-600">Let's start with basic project and client details</p>
                </div>

                <div className="grid md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <div>
                      <Label htmlFor="project_title">Project Title</Label>
                      <Input
                        id="project_title"
                        data-testid="project-title-input"
                        placeholder="Infrastructure Modernization Project"
                        value={formData.project_title}
                        onChange={(e) => updateFormData('project_title', e.target.value)}
                      />
                    </div>

                    <div>
                      <Label htmlFor="client_name">Client Company</Label>
                      <Input
                        id="client_name"
                        data-testid="client-name-input"
                        placeholder="ABC Healthcare"
                        value={formData.company_info.client_name}
                        onChange={(e) => updateFormData('company_info.client_name', e.target.value)}
                      />
                    </div>

                    <div>
                      <Label htmlFor="client_contact">Client Contact Person</Label>
                      <Input
                        id="client_contact"
                        data-testid="client-contact-input"
                        placeholder="John Smith"
                        value={formData.company_info.client_contact}
                        onChange={(e) => updateFormData('company_info.client_contact', e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <Label htmlFor="client_email">Client Email</Label>
                      <Input
                        id="client_email"
                        data-testid="client-email-input"
                        type="email"
                        placeholder="john.smith@abchealthcare.com"
                        value={formData.company_info.client_email}
                        onChange={(e) => updateFormData('company_info.client_email', e.target.value)}
                      />
                    </div>

                    <div>
                      <Label htmlFor="client_phone">Client Phone</Label>
                      <Input
                        id="client_phone"
                        data-testid="client-phone-input"
                        placeholder="(555) 123-4567"
                        value={formData.company_info.client_phone}
                        onChange={(e) => updateFormData('company_info.client_phone', e.target.value)}
                      />
                    </div>

                    <div>
                      <Label htmlFor="client_industry">Client Industry</Label>
                      <Select onValueChange={(value) => updateFormData('company_info.client_industry', value)}>
                        <SelectTrigger data-testid="client-industry-select">
                          <SelectValue placeholder="Select industry" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="healthcare">Healthcare</SelectItem>
                          <SelectItem value="financial">Financial Services</SelectItem>
                          <SelectItem value="retail">Retail & E-commerce</SelectItem>
                          <SelectItem value="manufacturing">Manufacturing</SelectItem>
                          <SelectItem value="technology">Technology</SelectItem>
                          <SelectItem value="education">Education</SelectItem>
                          <SelectItem value="government">Government</SelectItem>
                          <SelectItem value="other">Other</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <Label htmlFor="executive_summary">Executive Summary</Label>
                    <Textarea
                      id="executive_summary"
                      data-testid="executive-summary-textarea"
                      placeholder="Provide a high-level overview of the project objectives and expected outcomes..."
                      rows={4}
                      value={formData.executive_summary}
                      onChange={(e) => updateFormData('executive_summary', e.target.value)}
                    />
                  </div>

                  <div>
                    <Label htmlFor="project_overview">Project Overview</Label>
                    <Textarea
                      id="project_overview"
                      data-testid="project-overview-textarea"
                      placeholder="Describe the detailed project scope, approach, and methodology..."
                      rows={4}
                      value={formData.project_overview}
                      onChange={(e) => updateFormData('project_overview', e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Step 1: Current State */}
            {currentStep === 1 && (
              <div className="space-y-6">
                <div className="text-center mb-8">
                  <h2 className="text-2xl font-semibold text-slate-900 mb-2">Current State Assessment</h2>
                  <p className="text-slate-600">Document the existing environment and pain points</p>
                </div>

                <div>
                  <Label htmlFor="current_state">Current State Summary</Label>
                  <Textarea
                    id="current_state"
                    data-testid="current-state-textarea"
                    placeholder="Describe the client's current IT infrastructure, applications, processes, and key challenges..."
                    rows={8}
                    value={formData.current_state}
                    onChange={(e) => updateFormData('current_state', e.target.value)}
                  />
                  <p className="text-sm text-slate-500 mt-2">
                    Include details about servers, endpoints, applications, networking, compliance requirements, and pain points
                  </p>
                </div>
              </div>
            )}

            {/* Step 2: Implementation Phases */}
            {currentStep === 2 && (
              <div className="space-y-6">
                <div className="text-center mb-8">
                  <h2 className="text-2xl font-semibold text-slate-900 mb-2">Implementation Phases</h2>
                  <p className="text-slate-600">Configure service components and costs for each phase</p>
                </div>

                <div className="flex justify-between items-center">
                  <h3 className="text-lg font-medium text-slate-900">Project Phases</h3>
                  <Button onClick={addPhase} variant="outline" size="sm" data-testid="add-phase-btn">
                    Add Phase
                  </Button>
                </div>

                <Tabs value={`phase-${0}`} className="w-full">
                  <TabsList className="grid w-full grid-cols-4">
                    {formData.phases.map((phase, index) => (
                      <TabsTrigger key={index} value={`phase-${index}`} data-testid={`phase-tab-${index}`}>
                        {phase.phase_name}
                      </TabsTrigger>
                    ))}
                  </TabsList>

                  {formData.phases.map((phase, phaseIndex) => (
                    <TabsContent key={phaseIndex} value={`phase-${phaseIndex}`} className="mt-6">
                      <Card>
                        <CardHeader>
                          <CardTitle className="flex items-center justify-between">
                            <Input
                              placeholder="Phase Name"
                              value={phase.phase_name}
                              onChange={(e) => {
                                const newPhases = [...formData.phases];
                                newPhases[phaseIndex].phase_name = e.target.value;
                                setFormData(prev => ({ ...prev, phases: newPhases }));
                              }}
                              className="max-w-xs"
                              data-testid={`phase-name-input-${phaseIndex}`}
                            />
                            <Badge variant="secondary">${phase.monthly_cost || 0}/month</Badge>
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          <div className="grid md:grid-cols-2 gap-4">
                            <div>
                              <Label>Duration</Label>
                              <Input
                                placeholder="e.g., 0-3 months"
                                value={phase.duration}
                                onChange={(e) => {
                                  const newPhases = [...formData.phases];
                                  newPhases[phaseIndex].duration = e.target.value;
                                  setFormData(prev => ({ ...prev, phases: newPhases }));
                                }}
                                data-testid={`phase-duration-input-${phaseIndex}`}
                              />
                            </div>
                            <div>
                              <Label>Implementation Cost</Label>
                              <Input
                                type="number"
                                placeholder="One-time cost"
                                value={phase.implementation_cost}
                                onChange={(e) => {
                                  const newPhases = [...formData.phases];
                                  newPhases[phaseIndex].implementation_cost = parseFloat(e.target.value) || 0;
                                  setFormData(prev => ({ ...prev, phases: newPhases }));
                                }}
                                data-testid={`phase-implementation-cost-${phaseIndex}`}
                              />
                            </div>
                          </div>

                          <div>
                            <Label>Phase Description</Label>
                            <Textarea
                              placeholder="Describe the phase objectives and activities..."
                              rows={3}
                              value={phase.description}
                              onChange={(e) => {
                                const newPhases = [...formData.phases];
                                newPhases[phaseIndex].description = e.target.value;
                                setFormData(prev => ({ ...prev, phases: newPhases }));
                              }}
                              data-testid={`phase-description-${phaseIndex}`}
                            />
                          </div>

                          <Separator />

                          {/* Service Components */}
                          <div className="space-y-4">
                            <div className="flex items-center justify-between">
                              <h4 className="font-medium text-slate-900">Service Components</h4>
                              <div className="space-x-2">
                                <Button
                                  onClick={() => addServiceComponent(phaseIndex, 'on_premise')}
                                  variant="outline"
                                  size="sm"
                                  data-testid={`add-onprem-service-${phaseIndex}`}
                                >
                                  Add On-Premise
                                </Button>
                                <Button
                                  onClick={() => addServiceComponent(phaseIndex, 'cloud')}
                                  variant="outline"
                                  size="sm"
                                  data-testid={`add-cloud-service-${phaseIndex}`}
                                >
                                  Add Cloud
                                </Button>
                                <Button
                                  onClick={() => addErpService(phaseIndex)}
                                  variant="outline"
                                  size="sm"
                                  data-testid={`add-erp-service-${phaseIndex}`}
                                >
                                  Add ERP Service
                                </Button>
                              </div>
                            </div>

                            {/* On-Premise Services */}
                            {phase.on_premise_services?.length > 0 && (
                              <div>
                                <h5 className="text-sm font-medium text-slate-700 mb-2">On-Premise Infrastructure</h5>
                                <div className="space-y-2">
                                  {phase.on_premise_services.map((service, serviceIndex) => (
                                    <div key={serviceIndex} className="grid grid-cols-4 gap-2 p-3 bg-slate-50 rounded-lg">
                                      <Select
                                        onValueChange={(value) => {
                                          const selectedCost = unitCosts.find(c => c.component === value);
                                          const newPhases = [...formData.phases];
                                          newPhases[phaseIndex].on_premise_services[serviceIndex] = {
                                            ...service,
                                            component_name: value,
                                            unit_cost: selectedCost?.monthly_rate || 0
                                          };
                                          setFormData(prev => ({ ...prev, phases: newPhases }));
                                        }}
                                      >
                                        <SelectTrigger data-testid={`onprem-service-select-${phaseIndex}-${serviceIndex}`}>
                                          <SelectValue placeholder="Select service" />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {unitCosts.filter(cost => cost.category === 'On-Premise').map(cost => (
                                            <SelectItem key={cost.component} value={cost.component}>
                                              {cost.component} (${cost.monthly_rate}/{cost.unit})
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                      <Input
                                        type="number"
                                        placeholder="Qty"
                                        value={service.quantity}
                                        onChange={(e) => {
                                          const newPhases = [...formData.phases];
                                          newPhases[phaseIndex].on_premise_services[serviceIndex].quantity = parseInt(e.target.value) || 1;
                                          setFormData(prev => ({ ...prev, phases: newPhases }));
                                        }}
                                        data-testid={`onprem-quantity-${phaseIndex}-${serviceIndex}`}
                                      />
                                      <Input
                                        type="number"
                                        placeholder="Unit Cost"
                                        value={service.unit_cost}
                                        onChange={(e) => {
                                          const newPhases = [...formData.phases];
                                          newPhases[phaseIndex].on_premise_services[serviceIndex].unit_cost = parseFloat(e.target.value) || 0;
                                          setFormData(prev => ({ ...prev, phases: newPhases }));
                                        }}
                                        data-testid={`onprem-unit-cost-${phaseIndex}-${serviceIndex}`}
                                      />
                                      <div className="flex items-center">
                                        <span className="text-sm font-medium text-slate-900">
                                          ${(service.quantity * service.unit_cost).toFixed(2)}
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Cloud Services */}
                            {phase.cloud_services?.length > 0 && (
                              <div>
                                <h5 className="text-sm font-medium text-slate-700 mb-2">Cloud Infrastructure</h5>
                                <div className="space-y-2">
                                  {phase.cloud_services.map((service, serviceIndex) => (
                                    <div key={serviceIndex} className="grid grid-cols-4 gap-2 p-3 bg-blue-50 rounded-lg">
                                      <Select
                                        onValueChange={(value) => {
                                          const selectedCost = unitCosts.find(c => c.component === value);
                                          const newPhases = [...formData.phases];
                                          newPhases[phaseIndex].cloud_services[serviceIndex] = {
                                            ...service,
                                            component_name: value,
                                            unit_cost: selectedCost?.monthly_rate || 0
                                          };
                                          setFormData(prev => ({ ...prev, phases: newPhases }));
                                        }}
                                      >
                                        <SelectTrigger data-testid={`cloud-service-select-${phaseIndex}-${serviceIndex}`}>
                                          <SelectValue placeholder="Select service" />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {unitCosts.filter(cost => cost.category === 'Cloud').map(cost => (
                                            <SelectItem key={cost.component} value={cost.component}>
                                              {cost.component} (${cost.monthly_rate}/{cost.unit})
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                      <Input
                                        type="number"
                                        placeholder="Qty"
                                        value={service.quantity}
                                        onChange={(e) => {
                                          const newPhases = [...formData.phases];
                                          newPhases[phaseIndex].cloud_services[serviceIndex].quantity = parseInt(e.target.value) || 1;
                                          setFormData(prev => ({ ...prev, phases: newPhases }));
                                        }}
                                        data-testid={`cloud-quantity-${phaseIndex}-${serviceIndex}`}
                                      />
                                      <Input
                                        type="number"
                                        placeholder="Unit Cost"
                                        value={service.unit_cost}
                                        onChange={(e) => {
                                          const newPhases = [...formData.phases];
                                          newPhases[phaseIndex].cloud_services[serviceIndex].unit_cost = parseFloat(e.target.value) || 0;
                                          setFormData(prev => ({ ...prev, phases: newPhases }));
                                        }}
                                        data-testid={`cloud-unit-cost-${phaseIndex}-${serviceIndex}`}
                                      />
                                      <div className="flex items-center">
                                        <span className="text-sm font-medium text-slate-900">
                                          ${(service.quantity * service.unit_cost).toFixed(2)}
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* ERP Services */}
                            {phase.erp_services?.length > 0 && (
                              <div>
                                <h5 className="text-sm font-medium text-slate-700 mb-2">ERP Managed Services</h5>
                                <div className="space-y-2">
                                  {phase.erp_services.map((erp, erpIndex) => (
                                    <div key={erpIndex} className="grid grid-cols-4 gap-2 p-3 bg-green-50 rounded-lg">
                                      <Select
                                        onValueChange={(value) => {
                                          const selectedErp = erpSystems.erp_systems?.find(e => e.name === value);
                                          const newPhases = [...formData.phases];
                                          newPhases[phaseIndex].erp_services[erpIndex] = {
                                            ...erp,
                                            name: value,
                                            type: selectedErp?.type || ''
                                          };
                                          setFormData(prev => ({ ...prev, phases: newPhases }));
                                        }}
                                      >
                                        <SelectTrigger data-testid={`erp-system-select-${phaseIndex}-${erpIndex}`}>
                                          <SelectValue placeholder="Select ERP" />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {erpSystems.erp_systems?.map(erp => (
                                            <SelectItem key={erp.name} value={erp.name}>
                                              {erp.name} ({erp.type})
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                      <Input
                                        type="number"
                                        placeholder="VMs"
                                        value={erp.vm_count}
                                        onChange={(e) => {
                                          const newPhases = [...formData.phases];
                                          newPhases[phaseIndex].erp_services[erpIndex].vm_count = parseInt(e.target.value) || 1;
                                          setFormData(prev => ({ ...prev, phases: newPhases }));
                                        }}
                                        data-testid={`erp-vm-count-${phaseIndex}-${erpIndex}`}
                                      />
                                      <Select
                                        onValueChange={(value) => {
                                          const newPhases = [...formData.phases];
                                          newPhases[phaseIndex].erp_services[erpIndex].support_level = value;
                                          setFormData(prev => ({ ...prev, phases: newPhases }));
                                        }}
                                      >
                                        <SelectTrigger data-testid={`erp-support-level-${phaseIndex}-${erpIndex}`}>
                                          <SelectValue placeholder="Support Level" />
                                        </SelectTrigger>
                                        <SelectContent>
                                          <SelectItem value="shared">Shared Support</SelectItem>
                                          <SelectItem value="dedicated">Dedicated Support</SelectItem>
                                          <SelectItem value="hybrid">Hybrid Model</SelectItem>
                                        </SelectContent>
                                      </Select>
                                      <div className="flex items-center">
                                        <span className="text-sm font-medium text-slate-900">
                                          ${(erp.vm_count * 500).toFixed(2)}
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    </TabsContent>
                  ))}
                </Tabs>
              </div>
            )}

            {/* Step 3: Terms & Conditions */}
            {currentStep === 3 && (
              <div className="space-y-6">
                <div className="text-center mb-8">
                  <h2 className="text-2xl font-semibold text-slate-900 mb-2">Terms & Conditions</h2>
                  <p className="text-slate-600">Configure project terms, assumptions, and scope exclusions</p>
                </div>

                <div className="grid md:grid-cols-2 gap-6">
                  <div>
                    <Label>Terms & Conditions</Label>
                    <Textarea
                      placeholder="Enter terms and conditions (one per line)"
                      rows={6}
                      value={formData.terms_conditions.join('\n')}
                      onChange={(e) => updateFormData('terms_conditions', e.target.value.split('\n').filter(t => t.trim()))}
                      data-testid="terms-conditions-textarea"
                    />
                  </div>

                  <div>
                    <Label>Project Assumptions</Label>
                    <Textarea
                      placeholder="Enter project assumptions (one per line)"
                      rows={6}
                      value={formData.assumptions.join('\n')}
                      onChange={(e) => updateFormData('assumptions', e.target.value.split('\n').filter(a => a.trim()))}
                      data-testid="assumptions-textarea"
                    />
                  </div>
                </div>

                <div>
                  <Label>Out of Scope</Label>
                  <Textarea
                    placeholder="Enter out of scope items (one per line)"
                    rows={4}
                    value={formData.out_of_scope.join('\n')}
                    onChange={(e) => updateFormData('out_of_scope', e.target.value.split('\n').filter(o => o.trim()))}
                    data-testid="out-of-scope-textarea"
                  />
                </div>
              </div>
            )}

            {/* Step 4: Generate SOW */}
            {currentStep === 4 && (
              <div className="space-y-6">
                {!generatedSOW ? (
                  <div className="text-center space-y-6">
                    <h2 className="text-2xl font-semibold text-slate-900">Generate Statement of Work</h2>
                    <p className="text-slate-600">Review your configuration and generate the professional SOW document</p>
                    
                    {/* Summary Cards */}
                    <div className="grid md:grid-cols-3 gap-6 mt-8">
                      <Card>
                        <CardContent className="p-6 text-center">
                          <h3 className="font-semibold text-slate-900">Project Phases</h3>
                          <p className="text-2xl font-bold text-blue-600 mt-2">{formData.phases.length}</p>
                        </CardContent>
                      </Card>
                      
                      <Card>
                        <CardContent className="p-6 text-center">
                          <h3 className="font-semibold text-slate-900">Final Monthly Cost</h3>
                          <p className="text-2xl font-bold text-green-600 mt-2">
                            ${formData.phases[formData.phases.length - 1]?.monthly_cost?.toFixed(2) || '0.00'}
                          </p>
                        </CardContent>
                      </Card>
                      
                      <Card>
                        <CardContent className="p-6 text-center">
                          <h3 className="font-semibold text-slate-900">Total Implementation</h3>
                          <p className="text-2xl font-bold text-orange-600 mt-2">
                            ${formData.phases.reduce((sum, phase) => sum + (phase.implementation_cost || 0), 0).toFixed(2)}
                          </p>
                        </CardContent>
                      </Card>
                    </div>

                    <Button 
                      onClick={generateSOW} 
                      disabled={generating}
                      size="lg"
                      className="px-8"
                      data-testid="generate-sow-btn"
                    >
                      {generating ? 'Generating SOW...' : 'Generate Professional SOW'}
                    </Button>
                  </div>
                ) : (
                  <div className="text-center space-y-6">
                    <div className="text-green-600 text-6xl mb-4">✓</div>
                    <h2 className="text-2xl font-semibold text-slate-900">SOW Generated Successfully!</h2>
                    <p className="text-slate-600">Your professional Statement of Work is ready for download</p>
                    
                    <div className="bg-green-50 border border-green-200 rounded-lg p-6 max-w-md mx-auto">
                      <h3 className="font-semibold text-green-900 mb-2">Document Details</h3>
                      <div className="space-y-1 text-sm text-green-700">
                        <p>SOW ID: {generatedSOW.sow_id}</p>
                        <p>Phases: {generatedSOW.total_phases}</p>
                        <p>Monthly Cost: ${generatedSOW.total_monthly_cost.toFixed(2)}</p>
                        <p>Implementation: ${generatedSOW.total_implementation_cost.toFixed(2)}</p>
                      </div>
                    </div>

                    <Button onClick={downloadSOW} size="lg" data-testid="download-sow-btn">
                      Download SOW PDF
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Navigation */}
            <div className="flex justify-between mt-8 pt-6 border-t">
              <Button
                onClick={() => setCurrentStep(Math.max(0, currentStep - 1))}
                disabled={currentStep === 0}
                variant="outline"
                data-testid="previous-step-btn"
              >
                Previous
              </Button>
              
              {currentStep < 4 ? (
                <Button
                  onClick={() => setCurrentStep(Math.min(4, currentStep + 1))}
                  data-testid="next-step-btn"
                >
                  Next
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

// Landing Page Component
const LandingPage = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-800">
      {/* Hero Section */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-blue-900/80 to-slate-900/80"></div>
        <div 
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage: `url('https://images.unsplash.com/39/lIZrwvbeRuuzqOoWJUEn_Photoaday_CSD%20%281%20of%201%29-5.jpg')`,
            backgroundSize: 'cover',
            backgroundPosition: 'center'
          }}
        ></div>
        
        <div className="relative max-w-7xl mx-auto px-4 py-24">
          <div className="text-center text-white">
            <h1 className="text-5xl font-bold mb-6">
              Resolve Tech Solutions
            </h1>
            <p className="text-xl mb-4 text-blue-100">
              Managed Services Cost Estimator & SOW Generator
            </p>
            <p className="text-lg mb-8 text-slate-300 max-w-2xl mx-auto">
              Generate professional Statements of Work with accurate cost calculations, 
              multi-phase implementation planning, and ERP service integration.
            </p>
            
            <Button 
              onClick={() => navigate('/estimator')}
              size="lg"
              className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-3 text-lg"
              data-testid="get-started-btn"
            >
              Get Started
            </Button>
          </div>
        </div>
      </div>

      {/* Features Section */}
      <div className="bg-white py-16">
        <div className="max-w-7xl mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-slate-900 mb-4">Comprehensive MSP Solutions</h2>
            <p className="text-slate-600 max-w-2xl mx-auto">
              Professional cost estimation for managed IT services with industry-leading accuracy and detail
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <Card className="border-0 shadow-lg">
              <CardContent className="p-8 text-center">
                <div 
                  className="w-16 h-16 bg-blue-100 rounded-lg mx-auto mb-4 bg-cover bg-center"
                  style={{ backgroundImage: `url('https://images.unsplash.com/photo-1600132806370-bf17e65e942f')` }}
                ></div>
                <h3 className="text-xl font-semibold text-slate-900 mb-3">Multi-Phase Planning</h3>
                <p className="text-slate-600">
                  Structure complex implementations across multiple phases with detailed cost breakdowns and timelines
                </p>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg">
              <CardContent className="p-8 text-center">
                <div 
                  className="w-16 h-16 bg-green-100 rounded-lg mx-auto mb-4 bg-cover bg-center"
                  style={{ backgroundImage: `url('https://images.unsplash.com/photo-1522071820081-009f0129c71c')` }}
                ></div>
                <h3 className="text-xl font-semibold text-slate-900 mb-3">ERP Integration</h3>
                <p className="text-slate-600">
                  Specialized support for SAP, Oracle, Workday, Salesforce, and other enterprise systems with VM-based pricing
                </p>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg">
              <CardContent className="p-8 text-center">
                <div 
                  className="w-16 h-16 bg-orange-100 rounded-lg mx-auto mb-4 bg-cover bg-center"
                  style={{ backgroundImage: `url('https://images.pexels.com/photos/5480781/pexels-photo-5480781.jpeg')` }}
                ></div>
                <h3 className="text-xl font-semibold text-slate-900 mb-3">Professional SOW Generation</h3>
                <p className="text-slate-600">
                  Generate comprehensive, professional PDF documents ready for client presentation and contract execution
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
};

function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/estimator" element={<CostEstimator />} />
        </Routes>
      </BrowserRouter>
    </div>
  );
}

export default App;