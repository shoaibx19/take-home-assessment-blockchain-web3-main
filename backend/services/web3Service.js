/**
 * Web3 Service for PatientConsentManager Smart Contract
 * 
 * This service provides an interface to interact with the deployed
 * PatientConsentManager smart contract using ethers.js
 */

const { ethers } = require("ethers");
const fs = require("fs");
const path = require("path");

class Web3Service {
    constructor() {
        this.provider = null;
        this.contract = null;
        this.contractAddress = null;
    }

    /**
     * Initialize the Web3 service with provider and contract
     * @param {string} rpcUrl - The RPC URL to connect to
     * @returns {Promise<boolean>} - Whether initialization was successful
     */
    async initialize(rpcUrl = "http://127.0.0.1:8545") {
        try {
            // Create provider
            this.provider = new ethers.JsonRpcProvider(rpcUrl);

            // Load deployment info
            const deploymentPath = path.join(__dirname, "..", "deployment.json");
            if (!fs.existsSync(deploymentPath)) {
                console.warn("No deployment.json found. Contract not deployed yet.");
                return false;
            }

            const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
            this.contractAddress = deployment.address;

            // Load contract ABI from compiled artifacts
            const abi = this.getContractABI();
            if (!abi) {
                console.warn("Could not load contract ABI.");
                return false;
            }

            // Create contract instance (read-only)
            this.contract = new ethers.Contract(this.contractAddress, abi, this.provider);

            console.log(`Web3Service initialized. Contract address: ${this.contractAddress}`);
            return true;
        } catch (error) {
            console.error("Error initializing Web3Service:", error.message);
            return false;
        }
    }

    /**
     * Get the contract ABI from compiled artifacts
     * @returns {Array|null} - The contract ABI or null if not found
     */
    getContractABI() {
        try {
            const artifactPath = path.join(
                __dirname,
                "..",
                "artifacts",
                "contracts",
                "PatientConsentManager.sol",
                "PatientConsentManager.json"
            );

            if (!fs.existsSync(artifactPath)) {
                // Try alternative path
                const altPath = path.join(__dirname, "..", "artifacts", "PatientConsentManager.json");
                if (fs.existsSync(altPath)) {
                    const artifact = JSON.parse(fs.readFileSync(altPath, "utf8"));
                    return artifact.abi;
                }
                return null;
            }

            const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
            return artifact.abi;
        } catch (error) {
            console.error("Error loading contract ABI:", error.message);
            return null;
        }
    }

    /**
     * Check if the service is properly initialized
     * @returns {boolean}
     */
    isInitialized() {
        return this.contract !== null && this.provider !== null;
    }

    /**
     * Get contract info for frontend
     * @returns {Object}
     */
    getContractInfo() {
        return {
            address: this.contractAddress,
            isDeployed: this.contract !== null,
            abi: this.getContractABI()
        };
    }

    // ============ Consent Functions ============

    /**
     * Check if active consent exists between patient and provider
     * @param {string} patientAddress 
     * @param {string} providerAddress 
     * @param {string} dataType 
     * @returns {Promise<{hasConsent: boolean, consentId: string}>}
     */
    async checkConsent(patientAddress, providerAddress, dataType) {
        if (!this.isInitialized()) {
            throw new Error("Web3Service not initialized");
        }

        const [hasConsent, consentId] = await this.contract.hasActiveConsent(
            patientAddress,
            providerAddress,
            dataType
        );

        return {
            hasConsent,
            consentId: consentId.toString()
        };
    }

    /**
     * Get consent history for a patient
     * @param {string} patientAddress 
     * @returns {Promise<Array>}
     */
    async getConsentHistory(patientAddress) {
        if (!this.isInitialized()) {
            throw new Error("Web3Service not initialized");
        }

        const consentIds = await this.contract.getPatientConsents(patientAddress);
        const consents = [];

        for (const id of consentIds) {
            const consent = await this.contract.getConsentRecord(id);
            consents.push({
                id: id.toString(),
                patientAddress: consent.patientAddress,
                providerAddress: consent.providerAddress,
                dataType: consent.dataType,
                timestamp: consent.timestamp.toString(),
                isActive: consent.isActive,
                expirationTime: consent.expirationTime.toString(),
                purpose: consent.purpose,
                isExpired: await this.contract.isConsentExpired(id)
            });
        }

        return consents;
    }

    /**
     * Get active consents for a patient
     * @param {string} patientAddress 
     * @returns {Promise<Array>}
     */
    async getActiveConsents(patientAddress) {
        if (!this.isInitialized()) {
            throw new Error("Web3Service not initialized");
        }

        const consentIds = await this.contract.getActivePatientConsents(patientAddress);
        const consents = [];

        for (const id of consentIds) {
            const consent = await this.contract.getConsentRecord(id);
            consents.push({
                id: id.toString(),
                patientAddress: consent.patientAddress,
                providerAddress: consent.providerAddress,
                dataType: consent.dataType,
                timestamp: consent.timestamp.toString(),
                isActive: consent.isActive,
                expirationTime: consent.expirationTime.toString(),
                purpose: consent.purpose
            });
        }

        return consents;
    }

    // ============ Access Request Functions ============

    /**
     * Get access requests for a patient
     * @param {string} patientAddress 
     * @returns {Promise<Array>}
     */
    async getAccessRequests(patientAddress) {
        if (!this.isInitialized()) {
            throw new Error("Web3Service not initialized");
        }

        const requestIds = await this.contract.getPatientRequests(patientAddress);
        const requests = [];

        for (const id of requestIds) {
            const request = await this.contract.getAccessRequest(id);
            requests.push({
                id: id.toString(),
                requester: request.requester,
                patientAddress: request.patientAddress,
                dataType: request.dataType,
                purpose: request.purpose,
                timestamp: request.timestamp.toString(),
                isApproved: request.isApproved,
                isProcessed: request.isProcessed
            });
        }

        return requests;
    }

    // ============ Provider Functions ============

    /**
     * Get consents granted to a provider
     * @param {string} providerAddress 
     * @returns {Promise<Array>}
     */
    async getProviderConsents(providerAddress) {
        if (!this.isInitialized()) {
            throw new Error("Web3Service not initialized");
        }

        const consentIds = await this.contract.getProviderConsents(providerAddress);
        const consents = [];

        for (const id of consentIds) {
            const consent = await this.contract.getConsentRecord(id);
            consents.push({
                id: id.toString(),
                patientAddress: consent.patientAddress,
                providerAddress: consent.providerAddress,
                dataType: consent.dataType,
                timestamp: consent.timestamp.toString(),
                isActive: consent.isActive,
                expirationTime: consent.expirationTime.toString(),
                purpose: consent.purpose,
                isExpired: await this.contract.isConsentExpired(id)
            });
        }

        return consents;
    }

    /**
     * Get active consent count for a provider
     * @param {string} providerAddress 
     * @returns {Promise<number>}
     */
    async getProviderActiveConsentCount(providerAddress) {
        if (!this.isInitialized()) {
            throw new Error("Web3Service not initialized");
        }

        const count = await this.contract.getProviderActiveConsentCount(providerAddress);
        return Number(count);
    }

    // ============ Event Query Functions ============

    /**
     * Query ConsentGranted events
     * @param {Object} filters - Filter options
     * @param {number} fromBlock - Starting block
     * @param {number} toBlock - Ending block
     * @returns {Promise<Array>}
     */
    async queryConsentGrantedEvents(filters = {}, fromBlock = 0, toBlock = "latest") {
        if (!this.isInitialized()) {
            throw new Error("Web3Service not initialized");
        }

        const filter = this.contract.filters.ConsentGranted(
            filters.consentId || null,
            filters.patient || null,
            filters.provider || null
        );

        const events = await this.contract.queryFilter(filter, fromBlock, toBlock);

        return events.map(event => ({
            consentId: event.args.consentId.toString(),
            patient: event.args.patient,
            provider: event.args.provider,
            dataType: event.args.dataType,
            timestamp: event.args.timestamp.toString(),
            blockNumber: event.blockNumber,
            transactionHash: event.transactionHash
        }));
    }

    /**
     * Query ConsentRevoked events
     * @param {Object} filters - Filter options
     * @param {number} fromBlock - Starting block
     * @param {number} toBlock - Ending block
     * @returns {Promise<Array>}
     */
    async queryConsentRevokedEvents(filters = {}, fromBlock = 0, toBlock = "latest") {
        if (!this.isInitialized()) {
            throw new Error("Web3Service not initialized");
        }

        const filter = this.contract.filters.ConsentRevoked(
            filters.consentId || null,
            filters.patient || null
        );

        const events = await this.contract.queryFilter(filter, fromBlock, toBlock);

        return events.map(event => ({
            consentId: event.args.consentId.toString(),
            patient: event.args.patient,
            timestamp: event.args.timestamp.toString(),
            blockNumber: event.blockNumber,
            transactionHash: event.transactionHash
        }));
    }

    /**
     * Query AccessRequested events
     * @param {Object} filters - Filter options
     * @param {number} fromBlock - Starting block
     * @param {number} toBlock - Ending block
     * @returns {Promise<Array>}
     */
    async queryAccessRequestedEvents(filters = {}, fromBlock = 0, toBlock = "latest") {
        if (!this.isInitialized()) {
            throw new Error("Web3Service not initialized");
        }

        const filter = this.contract.filters.AccessRequested(
            filters.requestId || null,
            filters.requester || null,
            filters.patient || null
        );

        const events = await this.contract.queryFilter(filter, fromBlock, toBlock);

        return events.map(event => ({
            requestId: event.args.requestId.toString(),
            requester: event.args.requester,
            patient: event.args.patient,
            dataType: event.args.dataType,
            timestamp: event.args.timestamp.toString(),
            blockNumber: event.blockNumber,
            transactionHash: event.transactionHash
        }));
    }

    // ============ Contract State Functions ============

    /**
     * Get contract counters
     * @returns {Promise<Object>}
     */
    async getContractStats() {
        if (!this.isInitialized()) {
            throw new Error("Web3Service not initialized");
        }

        const [consentCounter, requestCounter, paused, admin] = await Promise.all([
            this.contract.consentCounter(),
            this.contract.requestCounter(),
            this.contract.paused(),
            this.contract.admin()
        ]);

        return {
            totalConsents: consentCounter.toString(),
            totalRequests: requestCounter.toString(),
            isPaused: paused,
            adminAddress: admin
        };
    }
}

// Export singleton instance
const web3Service = new Web3Service();
module.exports = { web3Service, Web3Service };
