const express = require('express');
const cors = require('cors');
require('dotenv').config();

// Auto-load mockup data when server starts
const mockPatients = require('./data/mockup-patients');
const mockProviders = require('./data/mockup-providers');

// Web3 Service
const { web3Service } = require('./services/web3Service');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Initialize Web3 Service
let web3Initialized = false;
(async () => {
  web3Initialized = await web3Service.initialize();
  if (web3Initialized) {
    console.log('✅ Web3 Service initialized successfully');
  } else {
    console.log('⚠️  Web3 Service not initialized - contract may not be deployed');
  }
})();

// Log loaded data on startup
console.log('='.repeat(60));
console.log('Healthcare Blockchain Backend Server Starting...');
console.log('='.repeat(60));
console.log(`Loaded ${mockPatients.mockPatients.patients.length} mock patients`);
console.log(`Loaded ${mockProviders.mockProviders.providers.length} mock providers`);
console.log(`Available data types: ${mockPatients.dataTypes.join(', ')}`);
console.log(`Available purposes: ${mockPatients.purposes.join(', ')}`);
console.log('='.repeat(60));

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    web3Initialized,
    data: {
      patients: mockPatients.mockPatients.patients.length,
      providers: mockProviders.mockProviders.providers.length
    }
  });
});

// ============ Patient Endpoints ============

// Get all patients
app.get('/api/patients', (req, res) => {
  res.json({
    success: true,
    data: mockPatients.mockPatients.patients,
    metadata: mockPatients.mockPatients.metadata
  });
});

// Get patient by ID
app.get('/api/patients/:patientId', (req, res) => {
  const { patientId } = req.params;
  const patient = mockPatients.mockPatients.patients.find(
    p => p.patientId === patientId
  );

  if (!patient) {
    return res.status(404).json({
      success: false,
      message: 'Patient not found'
    });
  }

  res.json({
    success: true,
    data: patient
  });
});

// Get patient data by type
app.get('/api/patients/:patientId/data/:dataType', (req, res) => {
  const { patientId, dataType } = req.params;
  const patient = mockPatients.mockPatients.patients.find(
    p => p.patientId === patientId
  );

  if (!patient) {
    return res.status(404).json({
      success: false,
      message: 'Patient not found'
    });
  }

  // Map data types to patient data structure
  const dataTypeMap = {
    'medical_records': patient.medicalHistory,
    'diagnostic_data': patient.laboratoryResults,
    'genetic_data': patient.geneticData,
    'imaging_data': patient.imagingStudies,
    'laboratory_results': patient.laboratoryResults,
    'prescription_history': patient.currentMedications,
    'vital_signs': patient.vitalSigns,
    'treatment_history': {
      conditions: patient.medicalHistory.conditions,
      surgeries: patient.medicalHistory.surgeries
    }
  };

  const data = dataTypeMap[dataType];

  if (!data) {
    return res.status(400).json({
      success: false,
      message: `Invalid data type. Available types: ${Object.keys(dataTypeMap).join(', ')}`
    });
  }

  res.json({
    success: true,
    data: data,
    dataType: dataType,
    patientId: patientId
  });
});

// ============ Provider Endpoints ============

// Get all providers
app.get('/api/providers', (req, res) => {
  res.json({
    success: true,
    data: mockProviders.mockProviders.providers,
    metadata: mockProviders.mockProviders.metadata
  });
});

// Get provider by ID
app.get('/api/providers/:providerId', (req, res) => {
  const { providerId } = req.params;
  const provider = mockProviders.mockProviders.providers.find(
    p => p.providerId === providerId
  );

  if (!provider) {
    return res.status(404).json({
      success: false,
      message: 'Provider not found'
    });
  }

  res.json({
    success: true,
    data: provider
  });
});

// Get available data types
app.get('/api/data-types', (req, res) => {
  res.json({
    success: true,
    data: mockPatients.dataTypes
  });
});

// Get available purposes
app.get('/api/purposes', (req, res) => {
  res.json({
    success: true,
    data: mockPatients.purposes
  });
});

// ============ Blockchain Contract Endpoints ============

// Get contract info
app.get('/api/contract/info', (req, res) => {
  // Try to read deployment info if available
  let deploymentInfo = null;
  try {
    const fs = require('fs');
    if (fs.existsSync('./deployment.json')) {
      deploymentInfo = JSON.parse(fs.readFileSync('./deployment.json', 'utf8'));
    }
  } catch (error) {
    console.error('Error reading deployment info:', error.message);
  }

  res.json({
    success: true,
    contract: {
      name: 'PatientConsentManager',
      network: deploymentInfo?.network || 'localhost',
      address: deploymentInfo?.address || null,
      deployed: !!deploymentInfo,
      web3Initialized
    },
    deployment: deploymentInfo
  });
});

// Get contract ABI
app.get('/api/contract/abi', (req, res) => {
  const abi = web3Service.getContractABI();

  if (!abi) {
    return res.status(404).json({
      success: false,
      message: 'Contract ABI not found. Please compile the contract first.'
    });
  }

  res.json({
    success: true,
    abi
  });
});

// Get contract stats
app.get('/api/contract/stats', async (req, res) => {
  if (!web3Service.isInitialized()) {
    return res.status(503).json({
      success: false,
      message: 'Web3 service not initialized'
    });
  }

  try {
    const stats = await web3Service.getContractStats();
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// ============ Consent Blockchain Endpoints ============

// Check consent status
app.get('/api/consent/check', async (req, res) => {
  if (!web3Service.isInitialized()) {
    return res.status(503).json({
      success: false,
      message: 'Web3 service not initialized'
    });
  }

  const { patient, provider, dataType } = req.query;

  if (!patient || !provider || !dataType) {
    return res.status(400).json({
      success: false,
      message: 'Missing required query parameters: patient, provider, dataType'
    });
  }

  try {
    const result = await web3Service.checkConsent(patient, provider, dataType);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// Get consent history for patient
app.get('/api/consent/history/:patientAddress', async (req, res) => {
  if (!web3Service.isInitialized()) {
    return res.status(503).json({
      success: false,
      message: 'Web3 service not initialized'
    });
  }

  const { patientAddress } = req.params;

  try {
    const consents = await web3Service.getConsentHistory(patientAddress);
    res.json({
      success: true,
      data: consents,
      count: consents.length
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// Get active consents for patient
app.get('/api/consent/active/:patientAddress', async (req, res) => {
  if (!web3Service.isInitialized()) {
    return res.status(503).json({
      success: false,
      message: 'Web3 service not initialized'
    });
  }

  const { patientAddress } = req.params;

  try {
    const consents = await web3Service.getActiveConsents(patientAddress);
    res.json({
      success: true,
      data: consents,
      count: consents.length
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// Get access requests for patient
app.get('/api/consent/requests/:patientAddress', async (req, res) => {
  if (!web3Service.isInitialized()) {
    return res.status(503).json({
      success: false,
      message: 'Web3 service not initialized'
    });
  }

  const { patientAddress } = req.params;

  try {
    const requests = await web3Service.getAccessRequests(patientAddress);
    res.json({
      success: true,
      data: requests,
      count: requests.length
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// Get consents granted to provider
app.get('/api/consent/provider/:providerAddress', async (req, res) => {
  if (!web3Service.isInitialized()) {
    return res.status(503).json({
      success: false,
      message: 'Web3 service not initialized'
    });
  }

  const { providerAddress } = req.params;

  try {
    const consents = await web3Service.getProviderConsents(providerAddress);
    res.json({
      success: true,
      data: consents,
      count: consents.length
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// Query contract events
app.get('/api/consent/events', async (req, res) => {
  if (!web3Service.isInitialized()) {
    return res.status(503).json({
      success: false,
      message: 'Web3 service not initialized'
    });
  }

  const { type, patient, provider, fromBlock, toBlock } = req.query;

  try {
    let events = [];
    const filters = { patient, provider };
    const from = fromBlock ? parseInt(fromBlock) : 0;
    const to = toBlock || 'latest';

    switch (type) {
      case 'granted':
        events = await web3Service.queryConsentGrantedEvents(filters, from, to);
        break;
      case 'revoked':
        events = await web3Service.queryConsentRevokedEvents(filters, from, to);
        break;
      case 'requested':
        events = await web3Service.queryAccessRequestedEvents(filters, from, to);
        break;
      default:
        // Return all event types
        const [granted, revoked, requested] = await Promise.all([
          web3Service.queryConsentGrantedEvents(filters, from, to),
          web3Service.queryConsentRevokedEvents(filters, from, to),
          web3Service.queryAccessRequestedEvents(filters, from, to)
        ]);
        events = {
          granted,
          revoked,
          requested
        };
    }

    res.json({
      success: true,
      data: events
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// ============ Start Server ============

app.listen(PORT, () => {
  console.log(`\n🚀 Server running on http://localhost:${PORT}`);
  console.log(`📊 API endpoints available at http://localhost:${PORT}/api`);
  console.log(`\nAvailable endpoints:`);
  console.log(`  GET /health - Health check`);
  console.log(`  GET /api/patients - Get all patients`);
  console.log(`  GET /api/patients/:patientId - Get patient by ID`);
  console.log(`  GET /api/patients/:patientId/data/:dataType - Get patient data by type`);
  console.log(`  GET /api/providers - Get all providers`);
  console.log(`  GET /api/providers/:providerId - Get provider by ID`);
  console.log(`  GET /api/data-types - Get available data types`);
  console.log(`  GET /api/purposes - Get available purposes`);
  console.log(`  GET /api/contract/info - Get contract deployment info`);
  console.log(`  GET /api/contract/abi - Get contract ABI`);
  console.log(`  GET /api/contract/stats - Get contract statistics`);
  console.log(`\n  [Blockchain Consent Endpoints]`);
  console.log(`  GET /api/consent/check?patient=&provider=&dataType= - Check consent`);
  console.log(`  GET /api/consent/history/:patientAddress - Get consent history`);
  console.log(`  GET /api/consent/active/:patientAddress - Get active consents`);
  console.log(`  GET /api/consent/requests/:patientAddress - Get access requests`);
  console.log(`  GET /api/consent/provider/:providerAddress - Get provider consents`);
  console.log(`  GET /api/consent/events?type=&patient=&provider= - Query events`);
  console.log(`\n`);
});
