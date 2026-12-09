import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CITIZEN_PASSPORT_MINT_PRICE_RESPITE,
  SOLANA_CITIZEN_PASSPORT_ITEM_ID,
  buildCitizenPassportSerial,
  buildPassportRecordFromMarketListing,
  canBuyCollectionPassListing,
  canMintNewCollectionPass,
  canModifyCollectionPass,
  computeCitizenPortfolioNetWorthUsd,
  evaluateMarketPulsePrediction,
  formatPassportCurrency,
  recordMarketPulseResult,
  walletHasOwnedOrListedCollectionPass,
  type CollectionPassMarketListing,
} from './citizenPassport';

test('buildCitizenPassportSerial is deterministic per normalized account key', () => {
  const s1 = buildCitizenPassportSerial('  Alice.Sol ');
  const s2 = buildCitizenPassportSerial('alice.sol');
  const s3 = buildCitizenPassportSerial('bob.sol');
  assert.match(s1, /^CR-SOL-\d{6}$/);
  assert.equal(s1, s2);
  assert.notEqual(s1, s3);
});

test('CITIZEN_PASSPORT_MINT_PRICE_RESPITE is a fair non-zero on-chain fee', () => {
  assert.equal(CITIZEN_PASSPORT_MINT_PRICE_RESPITE, 25);
});

test('computeCitizenPortfolioNetWorthUsd sums SOL, USDC, RESPITE, CerCoins, and CerBucks accurately', () => {
  const netWorth = computeCitizenPortfolioNetWorthUsd({
    solBalance: 2,
    solUsdPrice: 150,
    usdcBalance: 45.5,
    respiteBalance: 500, // 500 * 0.01 = 5
    cercoinBalance: 200, // 200 * 0.01 = 2
    cerbuckBalance: 1500, // 1500 * 0.001 = 1.5
  });
  assert.equal(netWorth, 354);
});

test('evaluateMarketPulsePrediction pays Verified 1.95x / Standard 1.85x RESPITE on win, refunds on flat close, and forfeits stake on loss', () => {
  const winVerified = evaluateMarketPulsePrediction({
    direction: 'bull',
    stakeRespite: 25,
    initialPriceUsd: 100,
    settledPriceUsd: 101.2,
    isVerifiedCitizen: true,
  });
  assert.equal(winVerified.outcomeStatus, 'win');
  assert.equal(winVerified.isWin, true);
  assert.equal(winVerified.actualDirection, 'bull');
  assert.equal(winVerified.payoutRespite, 49);
  assert.equal(winVerified.netRespite, 24);
  assert.equal(winVerified.xpReward, 25);

  const pushFlat = evaluateMarketPulsePrediction({
    direction: 'bear',
    stakeRespite: 50,
    initialPriceUsd: 60.45,
    settledPriceUsd: 60.45,
    isVerifiedCitizen: false,
  });
  assert.equal(pushFlat.outcomeStatus, 'push');
  assert.equal(pushFlat.isWin, false);
  assert.equal(pushFlat.actualDirection, 'flat');
  assert.equal(pushFlat.payoutRespite, 50);
  assert.equal(pushFlat.netRespite, 0);

  const missUnverified = evaluateMarketPulsePrediction({
    direction: 'bull',
    stakeRespite: 10,
    initialPriceUsd: 100,
    settledPriceUsd: 98.5,
    isVerifiedCitizen: false,
  });
  assert.equal(missUnverified.outcomeStatus, 'loss');
  assert.equal(missUnverified.isWin, false);
  assert.equal(missUnverified.actualDirection, 'bear');
  assert.equal(missUnverified.payoutRespite, 0);
  assert.equal(missUnverified.netRespite, -10);
  assert.equal(missUnverified.xpReward, 8);
});

test('recordMarketPulseResult updates streak, bestStreak, staked total, and earned RESPITE cleanly', () => {
  const start = {
    wins: 0,
    rounds: 0,
    streak: 0,
    bestStreak: 0,
    totalRespiteStaked: 0,
    totalRespiteEarned: 0,
  };
  const afterWin1 = recordMarketPulseResult(start, {
    outcomeStatus: 'win',
    isWin: true,
    stakeRespite: 10,
    payoutRespite: 19,
  });
  const afterWin2 = recordMarketPulseResult(afterWin1, {
    outcomeStatus: 'win',
    isWin: true,
    stakeRespite: 25,
    payoutRespite: 49,
  });
  const afterPush = recordMarketPulseResult(afterWin2, {
    outcomeStatus: 'push',
    isWin: false,
    stakeRespite: 10,
    payoutRespite: 10,
  });
  const afterLoss = recordMarketPulseResult(afterPush, {
    outcomeStatus: 'loss',
    isWin: false,
    stakeRespite: 10,
    payoutRespite: 0,
  });

  assert.equal(afterWin2.streak, 2);
  assert.equal(afterPush.streak, 2); // Push preserves streak & does not count as decided round
  assert.equal(afterLoss.wins, 2);
  assert.equal(afterLoss.rounds, 3);
  assert.equal(afterLoss.streak, 0);
  assert.equal(afterLoss.bestStreak, 2);
  assert.equal(afterLoss.totalRespiteStaked, 55);
  assert.equal(afterLoss.totalRespiteEarned, 78);
});

test('formatPassportCurrency formats multi-currency amounts cleanly', () => {
  assert.equal(formatPassportCurrency(10, 16000, 'idr'), 'Rp 160,000');
  assert.equal(formatPassportCurrency(12.5, 1, 'usd'), '$12.50');
});

const SAMPLE_PASS_LISTING: CollectionPassMarketListing = {
  listingId: 'pass-listing-1',
  serialId: 'CR-SOL-123456',
  mintedAtIso: '2026-12-01T10:00:00.000Z',
  sellerWallet: '9vPHY8k6uTestSellerWallet1111111111111111r3oMT',
  sellerDisplayName: 'Ariana',
  avatarUrl: '/assets/aistudio/avatars/player_female_default.png',
  roleLabel: 'Founder',
  theme: 'coingecko_meadow',
  displayCurrency: 'eur',
  showAchievementBadge: true,
  achievementTitle: 'Genesis Collector',
  priceRespite: 40,
  listedAtIso: '2026-12-08T12:00:00.000Z',
  mintTxHash: '5mintSigSample',
  mintExplorerUrl: 'https://solscan.io/tx/5mintSigSample?cluster=devnet',
};

test('canModifyCollectionPass enforces strict immutability once minted', () => {
  assert.equal(canModifyCollectionPass(false), true);
  assert.equal(canModifyCollectionPass(true), false);
});

test('walletHasOwnedOrListedCollectionPass and canMintNewCollectionPass enforce 1 Pass per Wallet', () => {
  const cleanState = walletHasOwnedOrListedCollectionPass({
    accountKey: 'BuyerWallet111',
    passportRecord: null,
    ownedItemIds: [],
    activeListings: [SAMPLE_PASS_LISTING],
  });
  assert.equal(cleanState.hasAnyPass, false);
  assert.equal(
    canMintNewCollectionPass({
      accountKey: 'BuyerWallet111',
      passportRecord: null,
      ownedItemIds: [],
      activeListings: [SAMPLE_PASS_LISTING],
    }).allowed,
    true,
  );

  const ownedById = canMintNewCollectionPass({
    accountKey: 'BuyerWallet111',
    passportRecord: null,
    ownedItemIds: [SOLANA_CITIZEN_PASSPORT_ITEM_ID],
    activeListings: [],
  });
  assert.equal(ownedById.allowed, false);
  assert.match(ownedById.reason || '', /1 Pass per Wallet/i);

  const listedBySeller = canMintNewCollectionPass({
    accountKey: SAMPLE_PASS_LISTING.sellerWallet.toLowerCase(),
    passportRecord: null,
    ownedItemIds: [],
    activeListings: [SAMPLE_PASS_LISTING],
  });
  assert.equal(listedBySeller.allowed, false);
  assert.match(listedBySeller.reason || '', /active Collection Pass listing/i);
});

test('canBuyCollectionPassListing enforces 1 Pass per Wallet, own listing unlist, and RESPITE balance', () => {
  const ownListing = canBuyCollectionPassListing({
    listing: SAMPLE_PASS_LISTING,
    buyerWallet: SAMPLE_PASS_LISTING.sellerWallet.toLowerCase(),
    buyerHoldsOrListsPass: true,
    buyerRespiteBalance: 0,
  });
  assert.equal(ownListing.allowed, true);
  assert.equal(ownListing.isOwnListing, true);

  const duplicatePassBlocked = canBuyCollectionPassListing({
    listing: SAMPLE_PASS_LISTING,
    buyerWallet: 'BuyerWallet222',
    buyerHoldsOrListsPass: true,
    buyerRespiteBalance: 500,
  });
  assert.equal(duplicatePassBlocked.allowed, false);
  assert.match(duplicatePassBlocked.reason || '', /1 Pass per Wallet/i);

  const lowBalanceBlocked = canBuyCollectionPassListing({
    listing: SAMPLE_PASS_LISTING,
    buyerWallet: 'BuyerWallet222',
    buyerHoldsOrListsPass: false,
    buyerRespiteBalance: 20,
  });
  assert.equal(lowBalanceBlocked.allowed, false);
  assert.match(lowBalanceBlocked.reason || '', /Insufficient RESPITE/i);

  const allowedBuy = canBuyCollectionPassListing({
    listing: SAMPLE_PASS_LISTING,
    buyerWallet: 'BuyerWallet222',
    buyerHoldsOrListsPass: false,
    buyerRespiteBalance: 100,
  });
  assert.equal(allowedBuy.allowed, true);
  assert.equal(allowedBuy.isOwnListing, false);
});

test('buildPassportRecordFromMarketListing transfers ownership while preserving immutable metadata', () => {
  const transferred = buildPassportRecordFromMarketListing({
    listing: SAMPLE_PASS_LISTING,
    newOwnerWallet: 'BuyerWallet999',
    newOwnerDisplayName: 'Raka',
    txHash: '5buyTxHash',
    explorerUrl: 'https://solscan.io/tx/5buyTxHash?cluster=devnet',
  });
  assert.equal(transferred.serialId, SAMPLE_PASS_LISTING.serialId);
  assert.equal(transferred.mintedAtIso, SAMPLE_PASS_LISTING.mintedAtIso);
  assert.equal(transferred.theme, SAMPLE_PASS_LISTING.theme);
  assert.equal(transferred.displayCurrency, SAMPLE_PASS_LISTING.displayCurrency);
  assert.equal(transferred.achievementTitle, SAMPLE_PASS_LISTING.achievementTitle);
  assert.equal(transferred.accountKey, 'buyerwallet999');
  assert.equal(transferred.displayName, 'Raka');
  assert.equal(transferred.mintPriceRespite, 40);
});
