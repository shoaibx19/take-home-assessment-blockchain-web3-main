import React, { useState, useEffect } from 'react';
import { ethers } from 'ethers';
import './Web3Connection.css';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001';

/**
 * Web3Connection Component
 * Handles wallet connection and smart contract initialization
 * Now loads full ABI from backend for complete contract interaction
 */
const Web3Connection = ({ account, setAccount, contract, setContract }) => {
  const [isConnecting, setIsConnecting] = useState(false);
  const [contractInfo, setContractInfo] = useState(null);
  const [contractABI, setContractABI] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchContractInfo();
    fetchContractABI();
  }, []);

  // Fetch contract deployment info
  const fetchContractInfo = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/contract/info`);
      const data = await response.json();
      if (data.success) {
        setContractInfo(data.contract);
      }
    } catch (err) {
      console.error('Error fetching contract info:', err);
    }
  };

  // Fetch full contract ABI from compiled artifacts
  const fetchContractABI = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/contract/abi`);
      const data = await response.json();
      if (data.success && data.abi) {
        setContractABI(data.abi);
      }
    } catch (err) {
      console.error('Error fetching contract ABI:', err);
    }
  };

  const connectWallet = async () => {
    try {
      setIsConnecting(true);
      setError(null);

      if (typeof window.ethereum !== 'undefined') {
        // Request account access
        const accounts = await window.ethereum.request({
          method: 'eth_requestAccounts',
        });

        if (accounts.length > 0) {
          setAccount(accounts[0]);

          // Create provider and signer (ethers v6)
          const provider = new ethers.BrowserProvider(window.ethereum);
          const signer = await provider.getSigner();

          // Load contract if address and ABI are available
          if (contractInfo?.address && contractABI) {
            try {
              const contractInstance = new ethers.Contract(
                contractInfo.address,
                contractABI,
                signer
              );
              setContract(contractInstance);
            } catch (contractError) {
              console.error('Error loading contract:', contractError);
              setError('Contract not deployed or address invalid.');
            }
          } else if (!contractInfo?.address) {
            setError('Contract not deployed. Run: cd backend && npm run deploy:local');
          } else if (!contractABI) {
            setError('Contract ABI not found. Compile contract first: cd backend && npx hardhat compile');
          }
        }
      } else {
        setError('MetaMask not installed. Please install MetaMask.');
      }
    } catch (err) {
      console.error('Error connecting wallet:', err);
      setError('Failed to connect: ' + err.message);
    } finally {
      setIsConnecting(false);
    }
  };

  const disconnectWallet = () => {
    setAccount(null);
    setContract(null);
  };

  return (
    <div className="card web3-connection">
      <h2>🔗 Web3 Connection</h2>

      {!account ? (
        <div>
          <p>Connect your Web3 wallet to interact with the smart contract.</p>
          <button
            className="button"
            onClick={connectWallet}
            disabled={isConnecting}
          >
            {isConnecting ? 'Connecting...' : 'Connect Wallet'}
          </button>
        </div>
      ) : (
        <div>
          <div className="info-box">
            <strong>Connected Account:</strong>
            <div className="account-address">{account}</div>
          </div>

          {contractInfo && (
            <div className="info-box">
              <strong>Contract:</strong>
              <div className="contract-address">
                {contractInfo.address || 'Not deployed'}
              </div>
              <div className="contract-network">
                Network: {contractInfo.network || 'localhost'}
              </div>
            </div>
          )}

          {contract && (
            <div className="status-badge status-active">
              ✓ Contract Loaded {contractABI ? `(${contractABI.length} methods)` : ''}
            </div>
          )}

          <button className="button" onClick={disconnectWallet}>
            Disconnect
          </button>
        </div>
      )}

      {error && (
        <div className="error-message" style={{ marginTop: '15px' }}>
          ⚠️ {error}
        </div>
      )}

      {!contractInfo?.address && (
        <div className="info-box" style={{ marginTop: '15px', background: '#fff3cd', borderColor: '#ffc107' }}>
          <strong>⚠️ Setup Required:</strong>
          <p>Deploy the contract first:</p>
          <code>cd backend && npm run deploy:local</code>
        </div>
      )}
    </div>
  );
};

export default Web3Connection;
