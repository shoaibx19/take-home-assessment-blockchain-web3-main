import React, { useState, useEffect, useCallback } from 'react';
import './AnalyticsDashboard.css';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001';

/**
 * AnalyticsDashboard Component
 * Task 4: Analytics dashboard - Show consent statistics and trends
 * Minimal clean design with key metrics
 */
const AnalyticsDashboard = ({ account }) => {
    const [stats, setStats] = useState({
        totalConsents: 0,
        activeConsents: 0,
        expiredConsents: 0,
        totalRequests: 0,
        pendingRequests: 0
    });
    const [loading, setLoading] = useState(false);
    const [contractStats, setContractStats] = useState(null);

    const fetchStats = useCallback(async () => {
        if (!account) return;

        setLoading(true);

        try {
            // Fetch consent history
            const historyRes = await fetch(`${API_BASE_URL}/api/consent/history/${account}`);
            const historyData = await historyRes.json();

            // Fetch requests
            const requestsRes = await fetch(`${API_BASE_URL}/api/consent/requests/${account}`);
            const requestsData = await requestsRes.json();

            // Fetch contract stats
            const contractRes = await fetch(`${API_BASE_URL}/api/contract/stats`);
            const contractData = await contractRes.json();

            if (historyData.success) {
                const consents = historyData.data;
                const now = Math.floor(Date.now() / 1000);

                const active = consents.filter(c =>
                    c.isActive && (c.expirationTime === '0' || parseInt(c.expirationTime) > now)
                ).length;

                const expired = consents.filter(c =>
                    c.expirationTime !== '0' && parseInt(c.expirationTime) <= now
                ).length;

                setStats(prev => ({
                    ...prev,
                    totalConsents: consents.length,
                    activeConsents: active,
                    expiredConsents: expired
                }));
            }

            if (requestsData.success) {
                const requests = requestsData.data;
                const pending = requests.filter(r => !r.isProcessed).length;

                setStats(prev => ({
                    ...prev,
                    totalRequests: requests.length,
                    pendingRequests: pending
                }));
            }

            if (contractData.success) {
                setContractStats(contractData.data);
            }

        } catch (err) {
            console.error('Error fetching stats:', err);
        } finally {
            setLoading(false);
        }
    }, [account]);

    useEffect(() => {
        fetchStats();
        // Refresh every 30 seconds
        const interval = setInterval(fetchStats, 30000);
        return () => clearInterval(interval);
    }, [fetchStats]);

    if (!account) {
        return (
            <div className="card analytics-dashboard">
                <h2>📊 Analytics</h2>
                <p className="no-data">Connect wallet to view analytics</p>
            </div>
        );
    }

    return (
        <div className="card analytics-dashboard">
            <div className="dashboard-header">
                <h2>📊 Analytics</h2>
                <button className="refresh-btn" onClick={fetchStats} disabled={loading}>
                    🔄
                </button>
            </div>

            <div className="stats-grid">
                <div className="stat-card stat-primary">
                    <div className="stat-value">{stats.totalConsents}</div>
                    <div className="stat-label">Total Consents</div>
                </div>

                <div className="stat-card stat-success">
                    <div className="stat-value">{stats.activeConsents}</div>
                    <div className="stat-label">Active</div>
                </div>

                <div className="stat-card stat-warning">
                    <div className="stat-value">{stats.expiredConsents}</div>
                    <div className="stat-label">Expired</div>
                </div>

                <div className="stat-card stat-info">
                    <div className="stat-value">{stats.pendingRequests}</div>
                    <div className="stat-label">Pending Requests</div>
                </div>
            </div>

            {contractStats && (
                <div className="contract-stats">
                    <h3>Contract Overview</h3>
                    <div className="contract-info-grid">
                        <div className="contract-stat">
                            <span className="label">Total Consents (All Users)</span>
                            <span className="value">{contractStats.totalConsents}</span>
                        </div>
                        <div className="contract-stat">
                            <span className="label">Total Requests (All Users)</span>
                            <span className="value">{contractStats.totalRequests}</span>
                        </div>
                        <div className="contract-stat">
                            <span className="label">Contract Status</span>
                            <span className={`value ${contractStats.isPaused ? 'paused' : 'active'}`}>
                                {contractStats.isPaused ? '⏸️ Paused' : '✅ Active'}
                            </span>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AnalyticsDashboard;
