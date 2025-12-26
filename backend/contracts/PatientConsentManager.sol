// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title PatientConsentManager
 * @author AI Health Chains Assessment
 * @notice Smart contract for managing patient consent and data access permissions
 * @dev Implements a decentralized consent management system for healthcare data
 * 
 * Features:
 * - Grant/revoke consent for data access
 * - Batch consent operations for gas efficiency
 * - Consent expiration handling
 * - Access request workflow with auto-grant
 * - Emergency pause functionality
 * - Provider-side view functions
 * 
 * Security Considerations:
 * - Uses custom errors for gas-efficient error handling
 * - Follows Checks-Effects-Interactions pattern
 * - Admin-controlled pause mechanism for emergencies
 * - All auth uses msg.sender (never tx.origin)
 */
contract PatientConsentManager {
    // ============ Custom Errors ============
    // More gas efficient than require() with string messages
    
    /// @notice Thrown when an invalid address is provided
    error InvalidAddress(address provided);
    
    /// @notice Thrown when patient tries to grant consent to themselves
    error CannotGrantToSelf();
    
    /// @notice Thrown when empty data type is provided
    error EmptyDataType();
    
    /// @notice Thrown when empty purpose is provided
    error EmptyPurpose();
    
    /// @notice Thrown when unauthorized caller tries to perform action
    error UnauthorizedCaller(address caller, address expected);
    
    /// @notice Thrown when trying to revoke inactive consent
    error ConsentNotActive(uint256 consentId);
    
    /// @notice Thrown when trying to process already processed request
    error RequestAlreadyProcessed(uint256 requestId);
    
    /// @notice Thrown when consent has expired
    error ConsentExpired(uint256 consentId, uint256 expiredAt);
    
    /// @notice Thrown when batch arrays have mismatched lengths
    error ArrayLengthMismatch(uint256 expected, uint256 actual);
    
    /// @notice Thrown when batch size exceeds maximum
    error MaxBatchSizeExceeded(uint256 provided, uint256 max);
    
    /// @notice Thrown when contract is paused
    error ContractPaused();
    
    /// @notice Thrown when request does not exist
    error RequestNotFound(uint256 requestId);

    // ============ Constants ============
    
    /// @notice Maximum number of consents in a single batch operation
    uint256 public constant MAX_BATCH_SIZE = 50;
    
    /// @notice Minimum duration for consent expiration (1 hour)
    uint256 public constant MIN_EXPIRATION_DURATION = 1 hours;

    // ============ Structs ============
    
    /**
     * @notice Represents a consent record
     * @dev Optimized struct packing: addresses (20 bytes) + uint256s + bool + strings
     */
    struct ConsentRecord {
        address patientAddress;      // The patient granting consent
        address providerAddress;     // The healthcare provider receiving consent
        string dataType;             // e.g., "medical_records", "diagnostic_data", "genetic_data"
        uint256 timestamp;           // When consent was granted
        bool isActive;               // Current active status
        uint256 expirationTime;      // Unix timestamp when consent expires (0 = no expiration)
        string purpose;              // e.g., "treatment", "research", "analytics"
    }

    /**
     * @notice Represents a data access request
     * @dev Providers request access, patients approve/deny
     */
    struct AccessRequest {
        address requester;           // Provider requesting access
        address patientAddress;      // Patient whose data is requested
        string dataType;             // Type of data requested
        string purpose;              // Purpose for data access
        uint256 timestamp;           // When request was created
        bool isApproved;             // Approval status
        bool isProcessed;            // Whether patient has responded
    }

    // ============ State Variables ============
    
    /// @notice Contract admin address (can pause/unpause)
    address public admin;
    
    /// @notice Emergency pause state
    bool public paused;
    
    /// @notice Mapping from consent ID to consent record
    mapping(uint256 => ConsentRecord) public consentRecords;
    
    /// @notice Mapping from patient address to array of consent IDs
    mapping(address => uint256[]) public patientConsents;
    
    /// @notice Mapping from provider address to array of consent IDs
    mapping(address => uint256[]) public providerConsents;
    
    /// @notice Mapping from request ID to access request
    mapping(uint256 => AccessRequest) public accessRequests;
    
    /// @notice Mapping from patient address to array of request IDs
    mapping(address => uint256[]) public patientRequests;

    /// @notice Counter for consent IDs
    uint256 public consentCounter;
    
    /// @notice Counter for request IDs
    uint256 public requestCounter;

    // ============ Events ============
    
    /// @notice Emitted when consent is granted
    event ConsentGranted(
        uint256 indexed consentId,
        address indexed patient,
        address indexed provider,
        string dataType,
        uint256 timestamp
    );

    /// @notice Emitted when consent is revoked
    event ConsentRevoked(
        uint256 indexed consentId,
        address indexed patient,
        uint256 timestamp
    );

    /// @notice Emitted when access is requested
    event AccessRequested(
        uint256 indexed requestId,
        address indexed requester,
        address indexed patient,
        string dataType,
        uint256 timestamp
    );

    /// @notice Emitted when access request is approved
    event AccessApproved(
        uint256 indexed requestId,
        address indexed patient,
        uint256 timestamp
    );

    /// @notice Emitted when access request is denied
    event AccessDenied(
        uint256 indexed requestId,
        address indexed patient,
        uint256 timestamp
    );

    /// @notice Emitted when batch consents are granted
    event BatchConsentsGranted(
        address indexed patient,
        uint256[] consentIds,
        uint256 timestamp
    );

    /// @notice Emitted when contract is paused
    event ContractPausedEvent(address indexed admin, uint256 timestamp);

    /// @notice Emitted when contract is unpaused
    event ContractUnpausedEvent(address indexed admin, uint256 timestamp);

    /// @notice Emitted when admin is transferred
    event AdminTransferred(address indexed previousAdmin, address indexed newAdmin);

    // ============ Modifiers ============
    
    /// @notice Ensures contract is not paused
    modifier whenNotPaused() {
        if (paused) revert ContractPaused();
        _;
    }

    /// @notice Ensures caller is admin
    modifier onlyAdmin() {
        if (msg.sender != admin) revert UnauthorizedCaller(msg.sender, admin);
        _;
    }

    // ============ Constructor ============
    
    /**
     * @notice Initializes the contract with the deployer as admin
     */
    constructor() {
        admin = msg.sender;
    }

    // ============ Core Functions ============

    /**
     * @notice Grant consent for data access
     * @dev Follows Checks-Effects-Interactions pattern
     * @param provider The address of the healthcare provider
     * @param dataType The type of data being consented to
     * @param expirationTime Unix timestamp when consent expires (0 for no expiration)
     * @param purpose The purpose for which data will be used
     * @return consentId The ID of the created consent record
     */
    function grantConsent(
        address provider,
        string calldata dataType,
        uint256 expirationTime,
        string calldata purpose
    ) public whenNotPaused returns (uint256) {
        // Checks
        if (provider == address(0)) revert InvalidAddress(provider);
        if (provider == msg.sender) revert CannotGrantToSelf();
        if (bytes(dataType).length == 0) revert EmptyDataType();
        if (bytes(purpose).length == 0) revert EmptyPurpose();

        // Effects
        uint256 consentId = consentCounter++;
        
        consentRecords[consentId] = ConsentRecord({
            patientAddress: msg.sender,
            providerAddress: provider,
            dataType: dataType,
            timestamp: block.timestamp,
            isActive: true,
            expirationTime: expirationTime,
            purpose: purpose
        });

        patientConsents[msg.sender].push(consentId);
        providerConsents[provider].push(consentId);

        // Interactions (events)
        emit ConsentGranted(
            consentId,
            msg.sender,
            provider,
            dataType,
            block.timestamp
        );

        return consentId;
    }

    /**
     * @notice Grant multiple consents in a single transaction
     * @dev Gas-efficient batch operation with MAX_BATCH_SIZE limit
     * @param providers Array of provider addresses
     * @param dataTypes Array of data types
     * @param expirationTimes Array of expiration timestamps
     * @param purposes Array of purposes
     * @return consentIds Array of created consent IDs
     */
    function grantBatchConsent(
        address[] calldata providers,
        string[] calldata dataTypes,
        uint256[] calldata expirationTimes,
        string[] calldata purposes
    ) external whenNotPaused returns (uint256[] memory consentIds) {
        uint256 length = providers.length;
        
        // Checks
        if (length > MAX_BATCH_SIZE) revert MaxBatchSizeExceeded(length, MAX_BATCH_SIZE);
        if (dataTypes.length != length) revert ArrayLengthMismatch(length, dataTypes.length);
        if (expirationTimes.length != length) revert ArrayLengthMismatch(length, expirationTimes.length);
        if (purposes.length != length) revert ArrayLengthMismatch(length, purposes.length);

        consentIds = new uint256[](length);

        // Effects - process each consent
        for (uint256 i = 0; i < length; ) {
            consentIds[i] = grantConsent(
                providers[i],
                dataTypes[i],
                expirationTimes[i],
                purposes[i]
            );
            unchecked { ++i; }
        }

        // Interactions
        emit BatchConsentsGranted(msg.sender, consentIds, block.timestamp);

        return consentIds;
    }

    /**
     * @notice Revoke a previously granted consent
     * @param consentId The ID of the consent to revoke
     */
    function revokeConsent(uint256 consentId) public whenNotPaused {
        ConsentRecord storage consent = consentRecords[consentId];
        
        // Checks
        if (consent.patientAddress != msg.sender) {
            revert UnauthorizedCaller(msg.sender, consent.patientAddress);
        }
        if (!consent.isActive) revert ConsentNotActive(consentId);

        // Effects
        consent.isActive = false;

        // Interactions
        emit ConsentRevoked(consentId, msg.sender, block.timestamp);
    }

    /**
     * @notice Request access to patient data
     * @param patient The address of the patient
     * @param dataType The type of data being requested
     * @param purpose The purpose for which data is needed
     * @return requestId The ID of the access request
     */
    function requestAccess(
        address patient,
        string calldata dataType,
        string calldata purpose
    ) public whenNotPaused returns (uint256) {
        // Checks
        if (patient == address(0)) revert InvalidAddress(patient);
        if (patient == msg.sender) revert CannotGrantToSelf();
        if (bytes(dataType).length == 0) revert EmptyDataType();
        if (bytes(purpose).length == 0) revert EmptyPurpose();

        // Effects
        uint256 requestId = requestCounter++;
        
        accessRequests[requestId] = AccessRequest({
            requester: msg.sender,
            patientAddress: patient,
            dataType: dataType,
            purpose: purpose,
            timestamp: block.timestamp,
            isApproved: false,
            isProcessed: false
        });

        patientRequests[patient].push(requestId);

        // Interactions
        emit AccessRequested(
            requestId,
            msg.sender,
            patient,
            dataType,
            block.timestamp
        );

        return requestId;
    }

    /**
     * @notice Approve or deny an access request
     * @param requestId The ID of the access request
     * @param approved Whether to approve the request
     */
    function respondToAccessRequest(
        uint256 requestId,
        bool approved
    ) public whenNotPaused {
        AccessRequest storage request = accessRequests[requestId];
        
        // Checks
        if (request.isProcessed) revert RequestAlreadyProcessed(requestId);
        if (request.patientAddress != msg.sender) {
            revert UnauthorizedCaller(msg.sender, request.patientAddress);
        }

        // Effects
        request.isProcessed = true;
        request.isApproved = approved;

        // Interactions
        if (approved) {
            emit AccessApproved(requestId, msg.sender, block.timestamp);
        } else {
            emit AccessDenied(requestId, msg.sender, block.timestamp);
        }
    }

    /**
     * @notice Approve request and automatically grant consent
     * @param requestId The request to approve
     * @param expirationTime Consent expiration (0 = no expiration)
     * @return consentId Created consent ID
     */
    function approveAccessRequestWithConsent(
        uint256 requestId,
        uint256 expirationTime
    ) external whenNotPaused returns (uint256 consentId) {
        AccessRequest storage request = accessRequests[requestId];
        
        // Checks
        if (request.requester == address(0)) revert RequestNotFound(requestId);
        if (request.isProcessed) revert RequestAlreadyProcessed(requestId);
        if (request.patientAddress != msg.sender) {
            revert UnauthorizedCaller(msg.sender, request.patientAddress);
        }

        // Effects - mark request as processed and approved
        request.isProcessed = true;
        request.isApproved = true;

        // Grant consent automatically
        consentId = grantConsent(
            request.requester,
            request.dataType,
            expirationTime,
            request.purpose
        );

        // Interactions
        emit AccessApproved(requestId, msg.sender, block.timestamp);

        return consentId;
    }

    // ============ View Functions ============

    /**
     * @notice Check if a provider has active consent for specific data type
     * @param patient The address of the patient
     * @param provider The address of the provider
     * @param dataType The type of data to check
     * @return hasConsent Whether active consent exists
     * @return consentId The ID of the consent if found
     */
    function hasActiveConsent(
        address patient,
        address provider,
        string calldata dataType
    ) public view returns (bool hasConsent, uint256 consentId) {
        uint256[] memory consents = patientConsents[patient];
        
        for (uint256 i = 0; i < consents.length; ) {
            ConsentRecord memory consent = consentRecords[consents[i]];
            if (
                consent.providerAddress == provider &&
                keccak256(bytes(consent.dataType)) == keccak256(bytes(dataType)) &&
                consent.isActive &&
                (consent.expirationTime == 0 || consent.expirationTime > block.timestamp)
            ) {
                return (true, consents[i]);
            }
            unchecked { ++i; }
        }
        
        return (false, 0);
    }

    /**
     * @notice Check if a consent has expired
     * @param consentId The consent ID to check
     * @return expired Whether the consent has expired
     */
    function isConsentExpired(uint256 consentId) public view returns (bool expired) {
        ConsentRecord memory consent = consentRecords[consentId];
        if (consent.expirationTime == 0) return false;
        return block.timestamp > consent.expirationTime;
    }

    /**
     * @notice Get all consent IDs for a patient
     * @param patient The address of the patient
     * @return Array of consent IDs
     */
    function getPatientConsents(address patient) public view returns (uint256[] memory) {
        return patientConsents[patient];
    }

    /**
     * @notice Get all active (non-expired) consent IDs for a patient
     * @param patient The address of the patient
     * @return activeConsents Array of active consent IDs
     */
    function getActivePatientConsents(address patient) external view returns (uint256[] memory activeConsents) {
        uint256[] memory allConsents = patientConsents[patient];
        uint256 activeCount = 0;

        // First pass: count active consents
        for (uint256 i = 0; i < allConsents.length; ) {
            ConsentRecord memory consent = consentRecords[allConsents[i]];
            if (consent.isActive && !isConsentExpired(allConsents[i])) {
                activeCount++;
            }
            unchecked { ++i; }
        }

        // Second pass: populate array
        activeConsents = new uint256[](activeCount);
        uint256 index = 0;
        for (uint256 i = 0; i < allConsents.length; ) {
            ConsentRecord memory consent = consentRecords[allConsents[i]];
            if (consent.isActive && !isConsentExpired(allConsents[i])) {
                activeConsents[index++] = allConsents[i];
            }
            unchecked { ++i; }
        }

        return activeConsents;
    }

    /**
     * @notice Get all consent IDs granted to a provider
     * @param provider The address of the provider
     * @return Array of consent IDs
     */
    function getProviderConsents(address provider) external view returns (uint256[] memory) {
        return providerConsents[provider];
    }

    /**
     * @notice Get count of active consents for a provider
     * @param provider The address of the provider
     * @return count Number of active consents
     */
    function getProviderActiveConsentCount(address provider) external view returns (uint256 count) {
        uint256[] memory consents = providerConsents[provider];
        for (uint256 i = 0; i < consents.length; ) {
            ConsentRecord memory consent = consentRecords[consents[i]];
            if (consent.isActive && !isConsentExpired(consents[i])) {
                count++;
            }
            unchecked { ++i; }
        }
        return count;
    }

    /**
     * @notice Get all request IDs for a patient
     * @param patient The address of the patient
     * @return Array of request IDs
     */
    function getPatientRequests(address patient) public view returns (uint256[] memory) {
        return patientRequests[patient];
    }

    /**
     * @notice Get consent record details
     * @param consentId The ID of the consent
     * @return The consent record
     */
    function getConsentRecord(uint256 consentId) public view returns (ConsentRecord memory) {
        return consentRecords[consentId];
    }

    /**
     * @notice Get access request details
     * @param requestId The ID of the request
     * @return The access request
     */
    function getAccessRequest(uint256 requestId) public view returns (AccessRequest memory) {
        return accessRequests[requestId];
    }

    // ============ Admin Functions ============

    /**
     * @notice Pause the contract in case of emergency
     * @dev Only callable by admin
     */
    function pause() external onlyAdmin {
        paused = true;
        emit ContractPausedEvent(msg.sender, block.timestamp);
    }

    /**
     * @notice Unpause the contract
     * @dev Only callable by admin
     */
    function unpause() external onlyAdmin {
        paused = false;
        emit ContractUnpausedEvent(msg.sender, block.timestamp);
    }

    /**
     * @notice Transfer admin role to new address
     * @param newAdmin The new admin address
     */
    function transferAdmin(address newAdmin) external onlyAdmin {
        if (newAdmin == address(0)) revert InvalidAddress(newAdmin);
        address previousAdmin = admin;
        admin = newAdmin;
        emit AdminTransferred(previousAdmin, newAdmin);
    }
}
