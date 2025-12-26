import React, { useState, useEffect, useCallback } from 'react';
import './App.css';
import Web3Connection from './components/Web3Connection';
import ConsentManager from './components/ConsentManager';
import PatientDataViewer from './components/PatientDataViewer';
import ConsentHistory from './components/ConsentHistory';
import AccessRequests from './components/AccessRequests';
import AnalyticsDashboard from './components/AnalyticsDashboard';
import useContractEvents from './hooks/useContractEvents';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001';

/**
 * Healthcare Blockchain Assessment - Main App
 * 
 * Features:
 * - Web3 wallet connection
 * - Consent management (grant/revoke)
 * - Consent history with expiration indicators
 * - Access request approval/denial
 * - Analytics dashboard
 * - Real-time event listening
 */
function App() {
  const [account, setAccount] = useState(null);
  const [contract, setContract] = useState(null);
  const [patients, setPatients] = useState([]);
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('consent'); // consent, history, requests, analytics
  const [eventLog, setEventLog] = useState([]);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [patientsRes, providersRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/patients`),
        fetch(`${API_BASE_URL}/api/providers`)
      ]);

      const patientsData = await patientsRes.json();
      const providersData = await providersRes.json();

      if (patientsData.success) {
        setPatients(patientsData.data);
      }
      if (providersData.success) {
        setProviders(providersData.data);
      }
    } catch (err) {
      setError('Failed to load data from backend');
      console.error('Error fetching data:', err);
    } finally {
      setLoading(false);
    }
  };

  // Real-time event handlers (Task 4: Event listening)
  const handleConsentGranted = useCallback((consentId, patient, provider, dataType, timestamp) => {
    console.log('🔔 ConsentGranted event:', { consentId: consentId.toString(), patient, provider });
    setEventLog(prev => [{
      type: 'ConsentGranted',
      consentId: consentId.toString(),
      timestamp: new Date().toLocaleTimeString()
    }, ...prev.slice(0, 4)]);
  }, []);

  const handleConsentRevoked = useCallback((consentId, patient, timestamp) => {
    console.log('🔔 ConsentRevoked event:', { consentId: consentId.toString(), patient });
    setEventLog(prev => [{
      type: 'ConsentRevoked',
      consentId: consentId.toString(),
      timestamp: new Date().toLocaleTimeString()
    }, ...prev.slice(0, 4)]);
  }, []);

  // Subscribe to contract events
  useContractEvents(contract, 'ConsentGranted', handleConsentGranted, !!contract);
  useContractEvents(contract, 'ConsentRevoked', handleConsentRevoked, !!contract);

  return (
    <div className="App">
      <header className="App-header">
        <h1>🏥 Healthcare Blockchain Assessment</h1>
        <p>Patient Consent Management System</p>
      </header>

      <div className="container">
        <Web3Connection
          account={account}
          setAccount={setAccount}
          contract={contract}
          setContract={setContract}
        />

        {error && (
          <div className="error-message">
            ⚠️ {error}
          </div>
        )}

        {/* Event Log (Task 4: Real-time events) */}
        {eventLog.length > 0 && (
          <div className="event-log">
            <strong>📡 Recent Events:</strong>
            {eventLog.map((event, i) => (
              <span key={i} className={`event-item ${event.type.toLowerCase()}`}>
                {event.type === 'ConsentGranted' ? '✅' : '❌'} #{event.consentId} ({event.timestamp})
              </span>
            ))}
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="nav-tabs">
          <button
            className={`tab ${activeTab === 'consent' ? 'active' : ''}`}
            onClick={() => setActiveTab('consent')}
          >
            📋 Consent
          </button>
          <button
            className={`tab ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => setActiveTab('history')}
          >
            📜 History
          </button>
          <button
            className={`tab ${activeTab === 'requests' ? 'active' : ''}`}
            onClick={() => setActiveTab('requests')}
          >
            📨 Requests
          </button>
          <button
            className={`tab ${activeTab === 'analytics' ? 'active' : ''}`}
            onClick={() => setActiveTab('analytics')}
          >
            📊 Analytics
          </button>
          <button
            className={`tab ${activeTab === 'data' ? 'active' : ''}`}
            onClick={() => setActiveTab('data')}
          >
            👤 Patient Data
          </button>
        </div>

        {loading ? (
          <div className="loading">Loading data...</div>
        ) : (
          <>
            {activeTab === 'consent' && (
              <ConsentManager
                account={account}
                contract={contract}
                patients={patients}
                providers={providers}
              />
            )}

            {activeTab === 'history' && (
              <ConsentHistory
                account={account}
                contract={contract}
              />
            )}

            {activeTab === 'requests' && (
              <AccessRequests
                account={account}
                contract={contract}
              />
            )}

            {activeTab === 'analytics' && (
              <AnalyticsDashboard
                account={account}
              />
            )}

            {activeTab === 'data' && (
              <PatientDataViewer
                patients={patients}
                providers={providers}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default App;
