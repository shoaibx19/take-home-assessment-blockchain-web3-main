const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("PatientConsentManager", function () {
  let consentManager;
  let owner;
  let patient;
  let provider;
  let otherAccount;

  beforeEach(async function () {
    [owner, patient, provider, otherAccount] = await ethers.getSigners();

    const PatientConsentManager = await ethers.getContractFactory("PatientConsentManager");
    consentManager = await PatientConsentManager.deploy();
    await consentManager.waitForDeployment();
  });

  describe("Deployment", function () {
    it("Should deploy successfully", async function () {
      expect(await consentManager.getAddress()).to.not.equal(ethers.ZeroAddress);
    });

    it("Should initialize with zero consent counter", async function () {
      expect(await consentManager.consentCounter()).to.equal(0);
    });

    it("Should initialize with zero request counter", async function () {
      expect(await consentManager.requestCounter()).to.equal(0);
    });

    it("Should set deployer as admin", async function () {
      expect(await consentManager.admin()).to.equal(owner.address);
    });

    it("Should initialize with paused = false", async function () {
      expect(await consentManager.paused()).to.equal(false);
    });
  });

  describe("Grant Consent", function () {
    it("Should allow patient to grant consent", async function () {
      const dataType = "medical_records";
      const expirationTime = 0; // No expiration
      const purpose = "treatment";

      await expect(
        consentManager.connect(patient).grantConsent(
          provider.address,
          dataType,
          expirationTime,
          purpose
        )
      ).to.emit(consentManager, "ConsentGranted");

      const consentId = await consentManager.consentCounter() - 1n;
      const consent = await consentManager.getConsentRecord(consentId);

      expect(consent.patientAddress).to.equal(patient.address);
      expect(consent.providerAddress).to.equal(provider.address);
      expect(consent.dataType).to.equal(dataType);
      expect(consent.isActive).to.be.true;
    });

    it("Should reject granting consent to self with custom error", async function () {
      await expect(
        consentManager.connect(patient).grantConsent(
          patient.address,
          "medical_records",
          0,
          "treatment"
        )
      ).to.be.revertedWithCustomError(consentManager, "CannotGrantToSelf");
    });

    it("Should reject granting consent with empty data type", async function () {
      await expect(
        consentManager.connect(patient).grantConsent(
          provider.address,
          "",
          0,
          "treatment"
        )
      ).to.be.revertedWithCustomError(consentManager, "EmptyDataType");
    });

    it("Should reject granting consent with empty purpose", async function () {
      await expect(
        consentManager.connect(patient).grantConsent(
          provider.address,
          "medical_records",
          0,
          ""
        )
      ).to.be.revertedWithCustomError(consentManager, "EmptyPurpose");
    });

    it("Should reject granting consent to zero address", async function () {
      await expect(
        consentManager.connect(patient).grantConsent(
          ethers.ZeroAddress,
          "medical_records",
          0,
          "treatment"
        )
      ).to.be.revertedWithCustomError(consentManager, "InvalidAddress");
    });
  });

  describe("Batch Consent Operations", function () {
    it("Should grant multiple consents in a single transaction", async function () {
      const providers = [provider.address, otherAccount.address];
      const dataTypes = ["medical_records", "diagnostic_data"];
      const expirationTimes = [0, 0];
      const purposes = ["treatment", "research"];

      const tx = await consentManager.connect(patient).grantBatchConsent(
        providers,
        dataTypes,
        expirationTimes,
        purposes
      );

      await expect(tx).to.emit(consentManager, "BatchConsentsGranted");

      // Verify consents were created
      const patientConsents = await consentManager.getPatientConsents(patient.address);
      expect(patientConsents.length).to.equal(2);
    });

    it("Should reject batch with mismatched array lengths", async function () {
      const providers = [provider.address, otherAccount.address];
      const dataTypes = ["medical_records"]; // Mismatch
      const expirationTimes = [0, 0];
      const purposes = ["treatment", "research"];

      await expect(
        consentManager.connect(patient).grantBatchConsent(
          providers,
          dataTypes,
          expirationTimes,
          purposes
        )
      ).to.be.revertedWithCustomError(consentManager, "ArrayLengthMismatch");
    });

    it("Should reject batch exceeding MAX_BATCH_SIZE", async function () {
      const maxBatchSize = await consentManager.MAX_BATCH_SIZE();
      const providers = Array(Number(maxBatchSize) + 1).fill(provider.address);
      const dataTypes = Array(Number(maxBatchSize) + 1).fill("medical_records");
      const expirationTimes = Array(Number(maxBatchSize) + 1).fill(0);
      const purposes = Array(Number(maxBatchSize) + 1).fill("treatment");

      await expect(
        consentManager.connect(patient).grantBatchConsent(
          providers,
          dataTypes,
          expirationTimes,
          purposes
        )
      ).to.be.revertedWithCustomError(consentManager, "MaxBatchSizeExceeded");
    });
  });

  describe("Revoke Consent", function () {
    it("Should allow patient to revoke their consent", async function () {
      // First grant consent
      await consentManager.connect(patient).grantConsent(
        provider.address,
        "medical_records",
        0,
        "treatment"
      );

      const consentId = await consentManager.consentCounter() - 1n;

      await expect(
        consentManager.connect(patient).revokeConsent(consentId)
      ).to.emit(consentManager, "ConsentRevoked");

      const consent = await consentManager.getConsentRecord(consentId);
      expect(consent.isActive).to.be.false;
    });

    it("Should reject revocation by non-patient with custom error", async function () {
      await consentManager.connect(patient).grantConsent(
        provider.address,
        "medical_records",
        0,
        "treatment"
      );

      const consentId = await consentManager.consentCounter() - 1n;

      await expect(
        consentManager.connect(otherAccount).revokeConsent(consentId)
      ).to.be.revertedWithCustomError(consentManager, "UnauthorizedCaller");
    });

    it("Should reject revoking already inactive consent", async function () {
      await consentManager.connect(patient).grantConsent(
        provider.address,
        "medical_records",
        0,
        "treatment"
      );

      const consentId = await consentManager.consentCounter() - 1n;
      await consentManager.connect(patient).revokeConsent(consentId);

      await expect(
        consentManager.connect(patient).revokeConsent(consentId)
      ).to.be.revertedWithCustomError(consentManager, "ConsentNotActive");
    });
  });

  describe("Request Access", function () {
    it("Should allow provider to request access", async function () {
      const dataType = "medical_records";
      const purpose = "treatment";

      await expect(
        consentManager.connect(provider).requestAccess(
          patient.address,
          dataType,
          purpose
        )
      ).to.emit(consentManager, "AccessRequested");

      const requestId = await consentManager.requestCounter() - 1n;
      const request = await consentManager.getAccessRequest(requestId);

      expect(request.requester).to.equal(provider.address);
      expect(request.dataType).to.equal(dataType);
      expect(request.isProcessed).to.be.false;
    });
  });

  describe("Approve Access Request With Consent", function () {
    it("Should approve request and automatically grant consent", async function () {
      // Provider requests access
      await consentManager.connect(provider).requestAccess(
        patient.address,
        "medical_records",
        "treatment"
      );

      const requestId = await consentManager.requestCounter() - 1n;

      // Patient approves with auto-grant
      const tx = await consentManager.connect(patient).approveAccessRequestWithConsent(
        requestId,
        0 // No expiration
      );

      await expect(tx).to.emit(consentManager, "AccessApproved");
      await expect(tx).to.emit(consentManager, "ConsentGranted");

      // Verify consent was created
      const [hasConsent] = await consentManager.hasActiveConsent(
        patient.address,
        provider.address,
        "medical_records"
      );
      expect(hasConsent).to.be.true;
    });

    it("Should reject approving already processed request", async function () {
      await consentManager.connect(provider).requestAccess(
        patient.address,
        "medical_records",
        "treatment"
      );

      const requestId = await consentManager.requestCounter() - 1n;

      // First approval
      await consentManager.connect(patient).approveAccessRequestWithConsent(requestId, 0);

      // Second attempt
      await expect(
        consentManager.connect(patient).approveAccessRequestWithConsent(requestId, 0)
      ).to.be.revertedWithCustomError(consentManager, "RequestAlreadyProcessed");
    });
  });

  describe("Consent Expiration", function () {
    it("Should correctly identify expired consent", async function () {
      // Grant consent with very short expiration (1 second in the past)
      const pastTime = Math.floor(Date.now() / 1000) - 1;
      
      await consentManager.connect(patient).grantConsent(
        provider.address,
        "medical_records",
        pastTime,
        "treatment"
      );

      const consentId = await consentManager.consentCounter() - 1n;
      const isExpired = await consentManager.isConsentExpired(consentId);
      
      expect(isExpired).to.be.true;
    });

    it("Should return false for non-expiring consent", async function () {
      await consentManager.connect(patient).grantConsent(
        provider.address,
        "medical_records",
        0, // No expiration
        "treatment"
      );

      const consentId = await consentManager.consentCounter() - 1n;
      const isExpired = await consentManager.isConsentExpired(consentId);
      
      expect(isExpired).to.be.false;
    });

    it("Should not include expired consents in active consents", async function () {
      const pastTime = Math.floor(Date.now() / 1000) - 1;
      
      // Grant one expired consent
      await consentManager.connect(patient).grantConsent(
        provider.address,
        "medical_records",
        pastTime,
        "treatment"
      );

      // Grant one active consent
      await consentManager.connect(patient).grantConsent(
        otherAccount.address,
        "diagnostic_data",
        0,
        "research"
      );

      const activeConsents = await consentManager.getActivePatientConsents(patient.address);
      expect(activeConsents.length).to.equal(1);
    });
  });

  describe("Check Active Consent", function () {
    it("Should return true for active consent", async function () {
      await consentManager.connect(patient).grantConsent(
        provider.address,
        "medical_records",
        0,
        "treatment"
      );

      const [hasConsent, consentId] = await consentManager.hasActiveConsent(
        patient.address,
        provider.address,
        "medical_records"
      );

      expect(hasConsent).to.be.true;
      expect(consentId).to.equal(0);
    });

    it("Should return false when no consent exists", async function () {
      const [hasConsent, consentId] = await consentManager.hasActiveConsent(
        patient.address,
        provider.address,
        "medical_records"
      );

      expect(hasConsent).to.be.false;
      expect(consentId).to.equal(0);
    });

    it("Should return false for revoked consent", async function () {
      await consentManager.connect(patient).grantConsent(
        provider.address,
        "medical_records",
        0,
        "treatment"
      );

      const consentId = await consentManager.consentCounter() - 1n;
      await consentManager.connect(patient).revokeConsent(consentId);

      const [hasConsent] = await consentManager.hasActiveConsent(
        patient.address,
        provider.address,
        "medical_records"
      );

      expect(hasConsent).to.be.false;
    });
  });

  describe("Provider View Functions", function () {
    it("Should return consents granted to provider", async function () {
      await consentManager.connect(patient).grantConsent(
        provider.address,
        "medical_records",
        0,
        "treatment"
      );

      await consentManager.connect(otherAccount).grantConsent(
        provider.address,
        "diagnostic_data",
        0,
        "research"
      );

      const providerConsents = await consentManager.getProviderConsents(provider.address);
      expect(providerConsents.length).to.equal(2);
    });

    it("Should return correct active consent count for provider", async function () {
      await consentManager.connect(patient).grantConsent(
        provider.address,
        "medical_records",
        0,
        "treatment"
      );

      await consentManager.connect(patient).grantConsent(
        provider.address,
        "diagnostic_data",
        0,
        "research"
      );

      // Revoke one consent
      await consentManager.connect(patient).revokeConsent(0);

      const activeCount = await consentManager.getProviderActiveConsentCount(provider.address);
      expect(activeCount).to.equal(1);
    });
  });

  describe("Admin Functions", function () {
    it("Should allow admin to pause contract", async function () {
      await expect(consentManager.connect(owner).pause())
        .to.emit(consentManager, "ContractPausedEvent");
      
      expect(await consentManager.paused()).to.be.true;
    });

    it("Should allow admin to unpause contract", async function () {
      await consentManager.connect(owner).pause();
      await expect(consentManager.connect(owner).unpause())
        .to.emit(consentManager, "ContractUnpausedEvent");
      
      expect(await consentManager.paused()).to.be.false;
    });

    it("Should reject non-admin pause attempts", async function () {
      await expect(
        consentManager.connect(patient).pause()
      ).to.be.revertedWithCustomError(consentManager, "UnauthorizedCaller");
    });

    it("Should reject operations when paused", async function () {
      await consentManager.connect(owner).pause();

      await expect(
        consentManager.connect(patient).grantConsent(
          provider.address,
          "medical_records",
          0,
          "treatment"
        )
      ).to.be.revertedWithCustomError(consentManager, "ContractPaused");
    });

    it("Should allow admin transfer", async function () {
      await expect(consentManager.connect(owner).transferAdmin(patient.address))
        .to.emit(consentManager, "AdminTransferred")
        .withArgs(owner.address, patient.address);

      expect(await consentManager.admin()).to.equal(patient.address);
    });

    it("Should reject admin transfer to zero address", async function () {
      await expect(
        consentManager.connect(owner).transferAdmin(ethers.ZeroAddress)
      ).to.be.revertedWithCustomError(consentManager, "InvalidAddress");
    });
  });
});
