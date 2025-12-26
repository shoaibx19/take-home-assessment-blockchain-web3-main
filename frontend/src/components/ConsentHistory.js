import React, { useState, useEffect, useCallback } from 'react';
import './ConsentHistory.css';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001';

/**
 * ConsentHistory Component
 * Displays consent history from blockchain with expiration indicators
 * Task 3: Display consent history + Task 4: Consent expiration visual indicators
 */
const ConsentHistory = ({ account, contract }) => {
    const [consents, setConsents] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [filter, setFilter] = useState('all'); // all, active, expired

    // Fetch consent history from backend API
    const fetchConsentHistory = useCallback(async () => {
        if (!account) return;

        setLoading(true);
        setError(null);

        try {
            const response = await fetch(`${API_BASE_URL}/api/consent/history/${account}`);
            const data = await response.json();

            if (data.success) {
                setConsents(data.data);
            } else {
                setError(data.message || 'Failed to fetch consent history');
            }
        } catch (err) {
            setError('Unable to connect to server. Is the backend running?');
        } finally {
            setLoading(false);
        }
    }, [account]);

    useEffect(() => {
        fetchConsentHistory();
    }, [fetchConsentHistory]);

    // Calculate time remaining for expiration
    const getExpirationInfo = (expirationTime) => {
        if (expirationTime === '0') {
            return { status: 'permanent', text: 'No Expiration', className: 'badge-permanent' };
        }

        const now = Math.floor(Date.now() / 1000);
        const expiry = parseInt(expirationTime);
        const remaining = expiry - now;

        if (remaining <= 0) {
            return { status: 'expired', text: 'Expired', className: 'badge-expired' };
        }

        const days = Math.floor(remaining / 86400);
        const hours = Math.floor((remaining % 86400) / 3600);

        if (days > 7) {
            return { status: 'active', text: `${days}d remaining`, className: 'badge-active' };
        } else if (days > 0) {
            return { status: 'expiring', text: `${days}d ${hours}h left`, className: 'badge-expiring' };
        } else {
            return { status: 'expiring', text: `${hours}h left`, className: 'badge-expiring' };
        }
    };

    // Format timestamp to readable date
    const formatDate = (timestamp) => {
        return new Date(parseInt(timestamp) * 1000).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    // Format address for display
    const formatAddress = (address) => {
        return `${address.slice(0, 6)}...${address.slice(-4)}`;
    };

    // Filter consents based on selection
    const filteredConsents = consents.filter(consent => {
        const expInfo = getExpirationInfo(consent.expirationTime);
        if (filter === 'active') return consent.isActive && expInfo.status !== 'expired';
        if (filter === 'expired') return !consent.isActive || expInfo.status === 'expired';
        return true;
    });

    if (!account) {
        return (
            <div className="card consent-history">
                <h2>📜 Consent History</h2>
                <p className="no-data">Connect your wallet to view consent history</p>
            </div>
        );
    }

    return (
        <div className="card consent-history">
            <div className="history-header">
                <h2>📜 Consent History</h2>
                <div className="filter-controls">
                    <button
                        className={`filter-btn ${filter === 'all' ? 'active' : ''}`}
                        onClick={() => setFilter('all')}
                    >
                        All ({consents.length})
                    </button>
                    <button
                        className={`filter-btn ${filter === 'active' ? 'active' : ''}`}
                        onClick={() => setFilter('active')}
                    >
                        Active
                    </button>
                    <button
                        className={`filter-btn ${filter === 'expired' ? 'active' : ''}`}
                        onClick={() => setFilter('expired')}
                    >
                        Expired
                    </button>
                    <button className="refresh-btn" onClick={fetchConsentHistory} disabled={loading}>
                        🔄
                    </button>
                </div>
            </div>

            {loading && <div className="loading">Loading consent history...</div>}

            {error && <div className="error-message">⚠️ {error}</div>}

            {!loading && !error && filteredConsents.length === 0 && (
                <p className="no-data">No consents found</p>
            )}

            {!loading && filteredConsents.length > 0 && (
                <div className="consents-table">
                    <div className="table-header">
                        <span>ID</span>
                        <span>Provider</span>
                        <span>Data Type</span>
                        <span>Purpose</span>
                        <span>Status</span>
                        <span>Expiration</span>
                    </div>
                    {filteredConsents.map((consent) => {
                        const expInfo = getExpirationInfo(consent.expirationTime);
                        return (
                            <div key={consent.id} className={`table-row ${consent.isActive ? '' : 'revoked'}`}>
                                <span className="consent-id">#{consent.id}</span>
                                <span className="address" title={consent.providerAddress}>
                                    {formatAddress(consent.providerAddress)}
                                </span>
                                <span className="data-type">{consent.dataType.replace(/_/g, ' ')}</span>
                                <span className="purpose">{consent.purpose}</span>
                                <span>
                                    <span className={`status-badge ${consent.isActive ? 'active' : 'revoked'}`}>
                                        {consent.isActive ? 'Active' : 'Revoked'}
                                    </span>
                                </span>
                                <span>
                                    <span className={`expiration-badge ${expInfo.className}`}>
                                        {expInfo.text}
                                    </span>
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default ConsentHistory;
