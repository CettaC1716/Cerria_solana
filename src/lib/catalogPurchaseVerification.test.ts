import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateNearCatalogPurchaseRpcResult,
  evaluatePurchaseTxReplay,
  isValidNearTxHashFormat,
  resolveRequiredRespiteAmount,
  RESPITE_UNITS_PER_WHOLE,
  type NearRpcTxResult,
} from './catalogPurchaseVerification';

const RESPITE_CONTRACT = 'respite.cerria-social.testnet';
const TREASURY_ACCOUNT = 'treasury.cerria-social.testnet';
const ASSETS_CONTRACT = 'assets.cerria-social.testnet';
const BUYER = 'rakyan.cerria-social.testnet';

function toB64Json(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64');
}

function makeFtTransferTx(params: {
  signer?: string;
  contract?: string;
  method?: 'ft_transfer' | 'ft_transfer_call';
  receiver?: string;
  wholeRespite?: number;
  successValue?: string;
  failed?: boolean;
  receiptFailed?: boolean;
}): NearRpcTxResult {
  const method = params.method ?? 'ft_transfer';
  const amountRaw = (BigInt(params.wholeRespite ?? 15) * RESPITE_UNITS_PER_WHOLE).toString();
  return {
    status: params.failed
      ? { Failure: { ActionError: 'failed' } }
      : {
          SuccessValue:
            params.successValue ??
            (method === 'ft_transfer_call' ? toB64Json(amountRaw) : ''),
        },
    transaction: {
      hash: '8E7U9K2M4P5Q6R7S8T9V1W2X3Y4Z5A6B7C8D9E1F2G3H',
      signer_id: params.signer ?? BUYER,
      receiver_id: params.contract ?? RESPITE_CONTRACT,
      actions: [
        {
          FunctionCall: {
            method_name: method,
            args: toB64Json({
              receiver_id: params.receiver ?? TREASURY_ACCOUNT,
              amount: amountRaw,
              memo: JSON.stringify({ catalog_purchase: 'nft_golden_poseidon_rod', quantity: 1 }),
            }),
          },
        },
      ],
    },
    receipts_outcome: params.receiptFailed
      ? [{ id: 'rcpt_1', outcome: { status: { Failure: 'panic' } } }]
      : [{ id: 'rcpt_1', outcome: { status: { SuccessValue: '' } } }],
  };
}

test('accepts valid ft_transfer settled to official Cerria Treasury Vault', () => {
  const res = evaluateNearCatalogPurchaseRpcResult({
    txResult: makeFtTransferTx({ wholeRespite: 15, receiver: TREASURY_ACCOUNT }),
    buyerAccountId: BUYER,
    skuId: 'nft_golden_poseidon_rod',
    quantity: 1,
    expectedRespite: 15,
    respiteContractId: RESPITE_CONTRACT,
    treasuryAccountId: TREASURY_ACCOUNT,
    assetsContractId: ASSETS_CONTRACT,
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.methodName, 'ft_transfer');
    assert.equal(res.receiverId, TREASURY_ACCOUNT);
    assert.equal(res.paidWholeRespite, 15);
  }
});

test('accepts valid ft_transfer_call to official Assets contract when full amount kept', () => {
  const res = evaluateNearCatalogPurchaseRpcResult({
    txResult: makeFtTransferTx({
      method: 'ft_transfer_call',
      receiver: ASSETS_CONTRACT,
      wholeRespite: 180,
    }),
    buyerAccountId: BUYER,
    skuId: 'spring_courtyard_villa',
    quantity: 1,
    expectedRespite: 180,
    respiteContractId: RESPITE_CONTRACT,
    treasuryAccountId: TREASURY_ACCOUNT,
    assetsContractId: ASSETS_CONTRACT,
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.methodName, 'ft_transfer_call');
    assert.equal(res.paidWholeRespite, 180);
  }
});

test('blocks NEP-141 ft_transfer_call silent refund when ft_resolve_transfer returns 0', () => {
  const res = evaluateNearCatalogPurchaseRpcResult({
    txResult: makeFtTransferTx({
      method: 'ft_transfer_call',
      receiver: ASSETS_CONTRACT,
      wholeRespite: 180,
      successValue: toB64Json('0'),
    }),
    buyerAccountId: BUYER,
    skuId: 'spring_courtyard_villa',
    quantity: 1,
    expectedRespite: 180,
    respiteContractId: RESPITE_CONTRACT,
    treasuryAccountId: TREASURY_ACCOUNT,
    assetsContractId: ASSETS_CONTRACT,
  });
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.code, 'underpaid_or_refunded');
  }
});

test('blocks underpayment price tampering against canonical SKU prices', () => {
  assert.equal(
    resolveRequiredRespiteAmount({
      skuId: 'electric_scooter_bike',
      quantity: 1,
      claimedRespite: 1,
    }),
    85,
  );
  const res = evaluateNearCatalogPurchaseRpcResult({
    txResult: makeFtTransferTx({ wholeRespite: 1, receiver: TREASURY_ACCOUNT }),
    buyerAccountId: BUYER,
    skuId: 'electric_scooter_bike',
    quantity: 1,
    expectedRespite: 1,
    respiteContractId: RESPITE_CONTRACT,
    treasuryAccountId: TREASURY_ACCOUNT,
    assetsContractId: ASSETS_CONTRACT,
  });
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.code, 'underpaid_or_refunded');
  }
});

test('blocks alt-wallet receiver diversion, fake token contract, and signer spoofing', () => {
  const diverted = evaluateNearCatalogPurchaseRpcResult({
    txResult: makeFtTransferTx({ receiver: 'attacker-alt.cerria-social.testnet', wholeRespite: 85 }),
    buyerAccountId: BUYER,
    skuId: 'electric_scooter_bike',
    quantity: 1,
    expectedRespite: 85,
    respiteContractId: RESPITE_CONTRACT,
    treasuryAccountId: TREASURY_ACCOUNT,
    assetsContractId: ASSETS_CONTRACT,
  });
  assert.equal(diverted.ok, false);
  if (!diverted.ok) assert.equal(diverted.code, 'unauthorized_receiver');

  const fakeToken = evaluateNearCatalogPurchaseRpcResult({
    txResult: makeFtTransferTx({ contract: 'fake-token.testnet', wholeRespite: 85 }),
    buyerAccountId: BUYER,
    skuId: 'electric_scooter_bike',
    quantity: 1,
    expectedRespite: 85,
    respiteContractId: RESPITE_CONTRACT,
    treasuryAccountId: TREASURY_ACCOUNT,
    assetsContractId: ASSETS_CONTRACT,
  });
  assert.equal(fakeToken.ok, false);
  if (!fakeToken.ok) assert.equal(fakeToken.code, 'invalid_token_contract');

  const spoofedSigner = evaluateNearCatalogPurchaseRpcResult({
    txResult: makeFtTransferTx({ signer: 'victim.cerria-social.testnet', wholeRespite: 85 }),
    buyerAccountId: BUYER,
    skuId: 'electric_scooter_bike',
    quantity: 1,
    expectedRespite: 85,
    respiteContractId: RESPITE_CONTRACT,
    treasuryAccountId: TREASURY_ACCOUNT,
    assetsContractId: ASSETS_CONTRACT,
  });
  assert.equal(spoofedSigner.ok, false);
  if (!spoofedSigner.ok) assert.equal(spoofedSigner.code, 'signer_mismatch');
});

test('blocks replay attacks across accounts/items while allowing idempotent retries', () => {
  assert.equal(evaluatePurchaseTxReplay([], BUYER, 'electric_scooter_bike').status, 'fresh');
  assert.equal(
    evaluatePurchaseTxReplay(
      [{ actor_near_account: BUYER, item_id: 'electric_scooter_bike', near_tx_hash: 'tx1' }],
      BUYER,
      'electric_scooter_bike',
    ).status,
    'idempotent_same_order',
  );
  assert.equal(
    evaluatePurchaseTxReplay(
      [{ actor_near_account: BUYER, item_id: 'electric_scooter_bike', near_tx_hash: 'tx1' }],
      BUYER,
      'spring_courtyard_villa',
    ).status,
    'replay_blocked',
  );
  assert.equal(
    evaluatePurchaseTxReplay(
      [{ actor_near_account: 'victim.cerria-social.testnet', item_id: 'electric_scooter_bike', near_tx_hash: 'tx1' }],
      BUYER,
      'electric_scooter_bike',
    ).status,
    'replay_blocked',
  );
  assert.equal(isValidNearTxHashFormat('8E7U9K2M4P5Q6R7S8T9V1W2X3Y4Z5A6B7C8D9E1F2G3H'), true);
  assert.equal(isValidNearTxHashFormat('bad-hash!'), false);
});
