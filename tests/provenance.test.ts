import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createDossierFromTask, createInitialTasks } from '../src/shared/demoData.ts';
import {
  canonicalizeDossierPayload,
  computeDossierDigest,
  sealDossierProvenance,
  verifyDossierDigest,
} from '../src/shared/provenance.ts';

describe('Dossier SHA-256 provenance digest', () => {
  it('produces identical canonical payloads regardless of evidence array ordering', () => {
    const task = createInitialTasks()[0];
    const base = createDossierFromTask(task);
    const reordered = {
      ...base,
      evidence: [...base.evidence].reverse(),
      voiceRecords: [...base.voiceRecords].reverse(),
    };
    assert.equal(canonicalizeDossierPayload(base), canonicalizeDossierPayload(reordered));
  });

  it('seals a dossier and verifies cleanly as VERIFIED', async () => {
    const task = createInitialTasks()[1];
    const raw = createDossierFromTask(task);
    const sealed = await sealDossierProvenance(raw);

    assert.equal(sealed.provenanceAlgorithm, 'SHA-256');
    assert.match(sealed.provenanceDigest || '', /^[a-f0-9]{64}$/);

    const check = await verifyDossierDigest(sealed);
    assert.equal(check.status, 'VERIFIED');
    assert.equal(check.computedDigest, sealed.provenanceDigest);
  });

  it('detects tampering after sealing and reports MODIFIED', async () => {
    const task = createInitialTasks()[1];
    const sealed = await sealDossierProvenance(createDossierFromTask(task));
    const tampered = {
      ...sealed,
      narrativeSummary: `${sealed.narrativeSummary} (altered)`,
    };

    const check = await verifyDossierDigest(tampered);
    assert.equal(check.status, 'MODIFIED');
    assert.notEqual(check.computedDigest, sealed.provenanceDigest);
  });

  it('reports UNSEALED for legacy dossiers without a recorded digest', async () => {
    const task = createInitialTasks()[0];
    const legacy = createDossierFromTask(task);
    const digest = await computeDossierDigest(legacy);
    const check = await verifyDossierDigest(legacy);

    assert.equal(check.status, 'UNSEALED');
    assert.equal(check.computedDigest, digest);
    assert.equal(check.recordedDigest, undefined);
  });
});
