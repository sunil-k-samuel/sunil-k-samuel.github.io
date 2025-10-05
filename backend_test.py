import requests
import sys
import json
from datetime import datetime

class MSPCostEstimatorTester:
    def __init__(self, base_url="https://msp-cost-estimator.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.tests_run = 0
        self.tests_passed = 0
        self.test_results = []

    def log_test(self, name, success, details="", response_data=None):
        """Log test results"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
        
        result = {
            "test_name": name,
            "success": success,
            "details": details,
            "response_data": response_data,
            "timestamp": datetime.now().isoformat()
        }
        self.test_results.append(result)
        
        status = "✅ PASSED" if success else "❌ FAILED"
        print(f"{status} - {name}")
        if details:
            print(f"   Details: {details}")
        if not success and response_data:
            print(f"   Response: {response_data}")
        print()

    def test_api_endpoint(self, name, method, endpoint, expected_status=200, data=None, headers=None):
        """Test a single API endpoint"""
        url = f"{self.api_url}/{endpoint}"
        if headers is None:
            headers = {'Content-Type': 'application/json'}

        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, timeout=30)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers, timeout=30)
            else:
                self.log_test(name, False, f"Unsupported method: {method}")
                return False, {}

            success = response.status_code == expected_status
            response_data = {}
            
            try:
                response_data = response.json()
            except:
                response_data = {"raw_response": response.text[:500]}

            details = f"Status: {response.status_code} (expected {expected_status})"
            if not success:
                details += f", Response: {response.text[:200]}"
            
            self.log_test(name, success, details, response_data if success else None)
            return success, response_data

        except requests.exceptions.Timeout:
            self.log_test(name, False, "Request timeout (30s)")
            return False, {}
        except requests.exceptions.ConnectionError:
            self.log_test(name, False, "Connection error - server may be down")
            return False, {}
        except Exception as e:
            self.log_test(name, False, f"Exception: {str(e)}")
            return False, {}

    def test_root_endpoint(self):
        """Test root API endpoint"""
        return self.test_api_endpoint("Root API Endpoint", "GET", "")

    def test_unit_costs(self):
        """Test unit costs endpoint"""
        success, data = self.test_api_endpoint("Unit Costs API", "GET", "unit-costs")
        
        if success and data:
            # Validate response structure
            if isinstance(data, list) and len(data) > 0:
                sample_item = data[0]
                required_fields = ['category', 'component', 'unit', 'monthly_rate']
                has_required_fields = all(field in sample_item for field in required_fields)
                
                if has_required_fields:
                    self.log_test("Unit Costs Data Structure", True, f"Found {len(data)} cost items with proper structure")
                else:
                    self.log_test("Unit Costs Data Structure", False, f"Missing required fields: {required_fields}")
            else:
                self.log_test("Unit Costs Data Structure", False, "Empty or invalid response format")
        
        return success

    def test_erp_systems(self):
        """Test ERP systems endpoint"""
        success, data = self.test_api_endpoint("ERP Systems API", "GET", "erp-systems")
        
        if success and data:
            # Validate response structure
            if 'erp_systems' in data and 'support_models' in data:
                erp_count = len(data.get('erp_systems', []))
                support_count = len(data.get('support_models', []))
                self.log_test("ERP Systems Data Structure", True, 
                            f"Found {erp_count} ERP systems and {support_count} support models")
            else:
                self.log_test("ERP Systems Data Structure", False, "Missing erp_systems or support_models")
        
        return success

    def test_sow_generation(self):
        """Test SOW generation with sample data"""
        sample_sow_data = {
            "project_title": "Test Infrastructure Modernization",
            "executive_summary": "This is a test executive summary for SOW generation testing.",
            "project_overview": "Test project overview describing the scope and approach.",
            "current_state": "Current state assessment for testing purposes.",
            "company_info": {
                "client_name": "Test Client Corp",
                "client_contact": "John Test",
                "client_email": "john.test@testcorp.com",
                "client_phone": "(555) 123-4567",
                "client_industry": "technology"
            },
            "phases": [
                {
                    "phase_name": "Stabilization Phase",
                    "duration": "0-3 months",
                    "description": "Initial stabilization and assessment phase",
                    "implementation_cost": 5000.0,
                    "scope_items": ["Assessment", "Documentation"],
                    "exit_criteria": ["Baseline established"],
                    "on_premise_services": [
                        {
                            "component_type": "on_premise",
                            "component_name": "Server Management",
                            "quantity": 5,
                            "unit_cost": 180.0,
                            "total_cost": 900.0
                        }
                    ],
                    "cloud_services": [
                        {
                            "component_type": "cloud",
                            "component_name": "Cloud Workload Management",
                            "quantity": 3,
                            "unit_cost": 60.0,
                            "total_cost": 180.0
                        }
                    ],
                    "erp_services": [
                        {
                            "name": "SAP",
                            "type": "Enterprise ERP",
                            "vm_count": 2,
                            "support_level": "shared"
                        }
                    ]
                }
            ],
            "terms_conditions": [
                "Payment terms: Net 30 days",
                "Service level agreements apply"
            ],
            "assumptions": [
                "Client provides necessary access",
                "No major infrastructure changes during project"
            ],
            "out_of_scope": [
                "Hardware procurement",
                "Third-party software licensing"
            ]
        }

        success, data = self.test_api_endpoint("SOW Generation", "POST", "generate-sow", 
                                             expected_status=200, data=sample_sow_data)
        
        if success and data:
            # Validate SOW response structure
            required_fields = ['sow_id', 'created_at', 'total_phases', 'total_monthly_cost', 
                             'total_implementation_cost', 'download_url']
            has_required_fields = all(field in data for field in required_fields)
            
            if has_required_fields:
                self.log_test("SOW Response Structure", True, 
                            f"SOW ID: {data.get('sow_id')}, Download URL: {data.get('download_url')}")
                return data.get('sow_id')  # Return SOW ID for download test
            else:
                self.log_test("SOW Response Structure", False, f"Missing required fields: {required_fields}")
        
        return None

    def test_sow_download(self, sow_id):
        """Test SOW PDF download"""
        if not sow_id:
            self.log_test("SOW Download", False, "No SOW ID provided")
            return False

        try:
            url = f"{self.api_url}/download-sow/{sow_id}"
            response = requests.get(url, timeout=30)
            
            success = response.status_code == 200
            if success:
                # Check if response is PDF
                content_type = response.headers.get('content-type', '')
                is_pdf = 'application/pdf' in content_type
                content_length = len(response.content)
                
                if is_pdf and content_length > 1000:  # PDF should be substantial
                    self.log_test("SOW Download", True, 
                                f"PDF downloaded successfully, size: {content_length} bytes")
                else:
                    self.log_test("SOW Download", False, 
                                f"Invalid PDF response, content-type: {content_type}, size: {content_length}")
            else:
                self.log_test("SOW Download", False, f"Download failed with status: {response.status_code}")
            
            return success
            
        except Exception as e:
            self.log_test("SOW Download", False, f"Download exception: {str(e)}")
            return False

    def test_sow_history(self):
        """Test SOW history endpoint"""
        return self.test_api_endpoint("SOW History", "GET", "sow-history")

    def run_all_tests(self):
        """Run all backend API tests"""
        print("🚀 Starting MSP Cost Estimator Backend API Tests")
        print(f"Testing against: {self.base_url}")
        print("=" * 60)
        
        # Test basic endpoints
        self.test_root_endpoint()
        self.test_unit_costs()
        self.test_erp_systems()
        
        # Test SOW generation and download
        sow_id = self.test_sow_generation()
        if sow_id:
            self.test_sow_download(sow_id)
        
        # Test history endpoint
        self.test_sow_history()
        
        # Print summary
        print("=" * 60)
        print(f"📊 Test Summary: {self.tests_passed}/{self.tests_run} tests passed")
        
        if self.tests_passed == self.tests_run:
            print("🎉 All tests passed!")
            return 0
        else:
            print("⚠️  Some tests failed. Check details above.")
            return 1

    def get_test_summary(self):
        """Get detailed test summary"""
        return {
            "total_tests": self.tests_run,
            "passed_tests": self.tests_passed,
            "failed_tests": self.tests_run - self.tests_passed,
            "success_rate": (self.tests_passed / self.tests_run * 100) if self.tests_run > 0 else 0,
            "test_results": self.test_results
        }

def main():
    tester = MSPCostEstimatorTester()
    exit_code = tester.run_all_tests()
    
    # Save detailed results
    summary = tester.get_test_summary()
    with open('/app/backend_test_results.json', 'w') as f:
        json.dump(summary, f, indent=2)
    
    return exit_code

if __name__ == "__main__":
    sys.exit(main())