import React from 'react';
import './TransactionStatus.css';

/**
 * TransactionStatus Component
 * Displays transaction state with visual indicators
 * States: idle, pending, mining, confirmed, failed
 */
const TransactionStatus = ({ status, hash, error, onClose }) => {
    if (status === 'idle') return null;

    const getStatusConfig = () => {
        switch (status) {
            case 'pending':
                return {
                    icon: '⏳',
                    text: 'Waiting for wallet confirmation...',
                    className: 'tx-pending',
                    showSpinner: true
                };
            case 'mining':
                return {
                    icon: '⛏️',
                    text: 'Transaction submitted. Mining...',
                    className: 'tx-mining',
                    showSpinner: true
                };
            case 'confirmed':
                return {
                    icon: '✅',
                    text: 'Transaction confirmed!',
                    className: 'tx-confirmed',
                    showSpinner: false
                };
            case 'failed':
                return {
                    icon: '❌',
                    text: 'Transaction failed',
                    className: 'tx-failed',
                    showSpinner: false
                };
            default:
                return {
                    icon: 'ℹ️',
                    text: 'Processing...',
                    className: 'tx-default',
                    showSpinner: true
                };
        }
    };

    const config = getStatusConfig();

    return (
        <div className={`transaction-status ${config.className}`}>
            <div className="tx-header">
                <span className="tx-icon">{config.icon}</span>
                <span className="tx-text">{config.text}</span>
                {config.showSpinner && <span className="tx-spinner"></span>}
                {(status === 'confirmed' || status === 'failed') && onClose && (
                    <button className="tx-close" onClick={onClose}>×</button>
                )}
            </div>

            {hash && (
                <div className="tx-hash">
                    <span>Tx: </span>
                    <code>{hash.slice(0, 10)}...{hash.slice(-8)}</code>
                </div>
            )}

            {error && status === 'failed' && (
                <div className="tx-error">{error}</div>
            )}
        </div>
    );
};

export default TransactionStatus;
