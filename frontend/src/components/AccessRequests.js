import React, { useState, useEffect, useCallback } from 'react';
import TransactionStatus from './TransactionStatus';
import './AccessRequests.css';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001';

/**
 * AccessRequests Component
 * Shows pending access requests and allows approval/denial
 * Task 3: Show access requests and allow approval/denial
 */
const AccessRequests = ({ account, contract }) => {
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [txStatus, setTxStatus] = useState('idle');
    const [txHash, setTxHash] = useState(null);
    const [txError, setTxError] = useState(null);
    const [processingId, setProcessingId] = useState(null);

    // Fetch access requests from backend
    const fetchRequests = useCallback(async () => {
        if (!account) return;

        setLoading(true);
        setError(null);

        try {
            const response = await fetch(`${API_BASE_URL}/api/consent/requests/${account}`);
            const data = await response.json();

            if (data.success) {
                // Filter to show only unprocessed requests
                const pendingRequests = data.data.filter(req => !req.isProcessed);
                setRequests(pendingRequests);
            } else {
                setError(data.message);
            }
        } catch (err) {
            setError('Unable to connect to server');
        } finally {
            setLoading(false);
        }
    }, [account]);

    useEffect(() => {
        fetchRequests();
    }, [fetchRequests]);

    // Handle approval/denial
    const handleResponse = async (requestId, approve) => {
        if (!contract) {
            setError('Contract not connected');
            return;
        }

        setProcessingId(requestId);
        setTxStatus('pending');
        setTxHash(null);
        setTxError(null);

        try {
            let tx;

            if (approve) {
                // Use approveAccessRequestWithConsent for auto-grant
                tx = await contract.approveAccessRequestWithConsent(requestId, 0); // 0 = no expiration
            } else {
                // Regular denial
                tx = await contract.respondToAccessRequest(requestId, false);
            }

            setTxHash(tx.hash);
            setTxStatus('mining');

            await tx.wait();
            setTxStatus('confirmed');

            // Refresh requests
            setTimeout(() => {
                fetchRequests();
                setTxStatus('idle');
                setProcessingId(null);
            }, 2000);

        } catch (err) {
            console.error('Transaction failed:', err);
            setTxStatus('failed');
            setTxError(err.message || 'Transaction failed');
            setProcessingId(null);
        }
    };

    // Format timestamp
    const formatDate = (timestamp) => {
        return new Date(parseInt(timestamp) * 1000).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    // Format address
    const formatAddress = (address) => {
        return `${address.slice(0, 6)}...${address.slice(-4)}`;
    };

    if (!account) {
        return (
            <div className="card access-requests">
                <h2>📨 Access Requests</h2>
                <p className="no-data">Connect your wallet to view access requests</p>
            </div>
        );
    }

    return (
        <div className="card access-requests">
            <div className="requests-header">
                <h2>📨 Access Requests</h2>
                <span className="request-count">{requests.length} pending</span>
                <button className="refresh-btn" onClick={fetchRequests} disabled={loading}>
                    🔄
                </button>
            </div>

            <TransactionStatus
                status={txStatus}
                hash={txHash}
                error={txError}
                onClose={() => setTxStatus('idle')}
            />

            {loading && <div className="loading">Loading requests...</div>}

            {error && <div className="error-message">⚠️ {error}</div>}

            {!loading && !error && requests.length === 0 && (
                <p className="no-data">No pending access requests</p>
            )}

            {!loading && requests.length > 0 && (
                <div className="requests-list">
                    {requests.map((request) => (
                        <div key={request.id} className="request-card">
                            <div className="request-info">
                                <div className="request-id">Request #{request.id}</div>
                                <div className="request-requester">
                                    <span className="label">From:</span>
                                    <span className="address" title={request.requester}>
                                        {formatAddress(request.requester)}
                                    </span>
                                </div>
                                <div className="request-details">
                                    <span className="data-type">{request.dataType.replace(/_/g, ' ')}</span>
                                    <span className="purpose">{request.purpose}</span>
                                </div>
                                <div className="request-time">{formatDate(request.timestamp)}</div>
                            </div>
                            <div className="request-actions">
                                <button
                                    className="btn-approve"
                                    onClick={() => handleResponse(request.id, true)}
                                    disabled={processingId !== null}
                                >
                                    {processingId === request.id ? '...' : '✓ Approve'}
                                </button>
                                <button
                                    className="btn-deny"
                                    onClick={() => handleResponse(request.id, false)}
                                    disabled={processingId !== null}
                                >
                                    {processingId === request.id ? '...' : '✕ Deny'}
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default AccessRequests;
