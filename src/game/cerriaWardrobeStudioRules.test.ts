import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_MALE_UNDERWEAR_ITEM_ID,
  DEFAULT_MALE_UNDERWEAR_OVERLAY,
  DEFAULT_WARDROBE_ANIM_SET_ID,
  EMPTY_WARDROBE_DRAFT,
  WARDROBE_STUDIO_ITEMS,
  applyItemSelectionToDraft,
  classifyDefaultAvatarSlotFromMeshName,
  collectUnownedItemsInDraft,
  convertWardrobeCerbuckPriceToCercoin,
  createSavedPresetFromDraft,
  createWardrobeHistory,
  enforcePublicModestyOnDraft,
  getVisibleBuiltInWardrobePresets,
  getWardrobeCatalogItemById,
  getWardrobeCatalogItemCurrency,
  getWardrobeCatalogItemPriceCercoin,
  getWardrobeCatalogItemPriceRespite,
  getWardrobeDraftStorageKey,
  isOnePieceGarmentItem,
  partitionWardrobeCategoryItems,
  purchaseWardrobeCatalogItem,
  pushWardrobeDraft,
  redoWardrobeDraft,
  registerOnePieceGarmentGlbPath,
  resolveStyleTagLayClipCandidates,
  resolveWardrobeDraftAnimStyle,
  resolveWardrobeDraftBodyShape,
  resolveWardrobeDraftFaceCustomization,
  resolveWardrobeDraftToModularOutfitUrls,
  resolveWardrobeGlassSurfaceMode,
  sanitizeDraftToOwnedOnly,
  shouldFlipWardrobeThumbY,
  undoWardrobeDraft,
  type WardrobeCatalogItem,
  type WardrobeOutfitDraft,
} from './cerriaWardrobeStudioRules';
import * as THREE from 'three';
import {
  ensurePerRigUniqueSkinMaterials,
  getBlitzFaceUvCalibration,
} from './cerriaFaceCompositor';
import {
  isOnePieceConnectedGarmentMeshes,
  measureGarmentMeshesVerticalSpan,
} from './cerriaShadersAndAssets';
import {
  WARDROBE_SERVER_CATALOG,
  handleWardrobePurchaseRequest,
  signWardrobeEntitlementReceipt,
} from '../../api/wardrobe-purchase';

test('partitionWardrobeCategoryItems cleanly separates Owned defaults & Blender items per gender and excludes legacy hollow outfits', () => {
  const femaleTop = partitionWardrobeCategoryItems('top', [], 'all', 'featured', 'female');
  assert.equal(femaleTop.owned.length, 7, 'Starter tee + 5 clean Blender female tops + 1 unisex knit are owned; Atelier Drop crop top stays locked until purchased');
  assert.equal(femaleTop.owned[0].isStarterDefault, true);
  assert.ok(!femaleTop.owned.some((i) => i.id === 'cerria_atelier_blaze_crop_f'));
  assert.ok(femaleTop.shop.some((i) => i.id === 'cerria_atelier_blaze_crop_f'));
  assert.ok(femaleTop.owned.some((i) => i.id === 'pbr_test_top_mil_campaign'));
  assert.ok(femaleTop.owned.some((i) => i.id === 'new_player_f_top_ringer'));
  assert.ok(femaleTop.owned.some((i) => i.id === 'new_player_f_top_halter'));
  assert.equal(femaleTop.shop.length, 1);
  assert.ok(femaleTop.owned.every((i) => i.gender === 'unisex' || i.gender === 'female'));

  const femaleTopAfterMint = partitionWardrobeCategoryItems(
    'top',
    ['cerria_atelier_blaze_crop_f'],
    'all',
    'featured',
    'female',
  );
  assert.ok(femaleTopAfterMint.owned.some((i) => i.id === 'cerria_atelier_blaze_crop_f'));

  const maleTop = partitionWardrobeCategoryItems('top', [], 'all', 'featured', 'male');
  assert.equal(maleTop.owned.length, 7, 'Starter tee + 5 clean Blender male tops + 1 unisex knit are owned; Atelier Drop street tee stays locked until purchased');
  assert.ok(!maleTop.owned.some((i) => i.id === 'cerria_atelier_blaze_tee_m'));
  assert.ok(maleTop.shop.some((i) => i.id === 'cerria_atelier_blaze_tee_m'));
  assert.ok(maleTop.owned.some((i) => i.id === 'pbr_test_top_mil_campaign'));
  assert.ok(maleTop.owned.some((i) => i.id === 'bl_bl_m_o2_top'));
  assert.ok(maleTop.owned.every((i) => i.gender === 'unisex' || i.gender === 'male'));

  // Unisex Hat category includes starter No Hat (owned) + Atelier Blaze White Cap (locked until purchased)
  for (const g of ['female', 'male'] as const) {
    const hats = partitionWardrobeCategoryItems('hat', [], 'all', 'featured', g);
    assert.ok(hats.owned.some((i) => i.id === 'starter_hat_none'));
    assert.ok(!hats.owned.some((i) => i.id === 'cerria_atelier_white_blaze_cap'));
    assert.ok(hats.shop.some((i) => i.id === 'cerria_atelier_white_blaze_cap'));
  }

  // Legacy broken blitz-female-01..04 / blitz-male-01..04 items must be completely gone
  assert.equal(getWardrobeCatalogItemById('blitz_f01_top'), null);
  assert.equal(getWardrobeCatalogItemById('blitz_f04_top'), null);
  assert.equal(getWardrobeCatalogItemById('blitz_m01_top'), null);

  // Body Shape: all shapes are free and owned by default
  const bodyPart = partitionWardrobeCategoryItems('body_shape', [], 'all', 'featured', 'male');
  assert.ok(bodyPart.owned.some((i) => i.id === 'body_m_vtaper'));
  assert.equal(bodyPart.shop.length, 0);

  // Paid face_eyes still partitions Owned vs Shop
  const eyesPart = partitionWardrobeCategoryItems('face_eyes', [], 'all', 'featured', 'male');
  assert.ok(eyesPart.shop.length >= 1);
  const boughtId = eyesPart.shop[0].id;
  const afterBuy = partitionWardrobeCategoryItems('face_eyes', [boughtId], 'all', 'featured', 'male');
  assert.ok(afterBuy.owned.some((i) => i.id === boughtId));
  assert.ok(!afterBuy.shop.some((i) => i.id === boughtId));

  const ownedFilter = partitionWardrobeCategoryItems('face_eyes', [boughtId], 'owned', 'featured', 'male');
  assert.equal(ownedFilter.shop.length, 0);

  const shopFilter = partitionWardrobeCategoryItems('body_shape', [boughtId], 'shop', 'price_asc', 'male');
  assert.equal(shopFilter.owned.length, 0);
  for (let i = 1; i < shopFilter.shop.length; i++) {
    assert.ok(shopFilter.shop[i].priceCerbuck >= shopFilter.shop[i - 1].priceCerbuck);
  }
});

test('Wardrobe undo/redo history and set-vs-slot mutual exclusivity work cleanly with Blender modular sets', () => {
  const fTop = getWardrobeCatalogItemById('new_player_f_top_halter')!;
  const fBottoms = getWardrobeCatalogItemById('bl_bl_f_o2_legs')!;
  const fSet = getWardrobeCatalogItemById('bl_set_f_outfit03')!;

  let h = createWardrobeHistory(EMPTY_WARDROBE_DRAFT);
  h = pushWardrobeDraft(h, applyItemSelectionToDraft(h.present, fTop));
  assert.equal(h.present.topId, fTop.id);

  h = pushWardrobeDraft(h, applyItemSelectionToDraft(h.present, fBottoms));
  assert.equal(h.present.bottomsId, fBottoms.id);

  // Equipping a full set clears conflicting top/bottoms/shoes
  h = pushWardrobeDraft(h, applyItemSelectionToDraft(h.present, fSet));
  assert.equal(h.present.setId, fSet.id);
  assert.equal(h.present.topId, null);
  assert.equal(h.present.bottomsId, null);

  // Undo restores previous top + bottoms
  h = undoWardrobeDraft(h);
  assert.equal(h.present.setId, null);
  assert.equal(h.present.topId, fTop.id);
  assert.equal(h.present.bottomsId, fBottoms.id);

  // Redo re-applies full set
  h = redoWardrobeDraft(h);
  assert.equal(h.present.setId, fSet.id);
});

test('Try-on locked items and opposite-gender items are sanitized cleanly to owned-only outfit URLs', () => {
  const draft = {
    ...EMPTY_WARDROBE_DRAFT,
    topId: 'new_player_f_top_halter',
    bottomsId: 'bl_bl_f_o2_legs',
    shoesId: 'bl_bl_f_o3_feet',
    hairId: 'bl_bl_f_o1_hair',
    setId: null,
    bodyShapeId: 'apparel_body_athletic_sculpt',
    eyeStyleId: 'face_eyes_espresso_doll',
    clothingTintHex: '#8ecae6',
  };
  const owned: string[] = [];
  const lockedFemale = collectUnownedItemsInDraft(draft, owned, 'female');
  assert.equal(lockedFemale.length, 1, 'Paid eye style is locked when unowned while body shapes are free');

  const sanitizedFemale = sanitizeDraftToOwnedOnly(draft, owned, 'female');
  assert.equal(sanitizedFemale.topId, 'new_player_f_top_halter');
  assert.equal(sanitizedFemale.bottomsId, 'bl_bl_f_o2_legs');
  assert.equal(sanitizedFemale.bodyShapeId, 'apparel_body_athletic_sculpt');
  assert.equal(sanitizedFemale.eyeStyleId, null);
  assert.equal(sanitizedFemale.clothingTintHex, '#8ecae6');

  const urlsFemale = resolveWardrobeDraftToModularOutfitUrls(sanitizedFemale, 'female');
  assert.equal(
    urlsFemale.torsoUrl,
    '/assets/outfit/cerria_torso_black_halter_top_o1_f.glb',
  );
  assert.equal(urlsFemale.costumeUrl, null);

  // Switching to Male frame must NEVER resolve a Female garment GLB onto a Male BaseDoll
  const urlsMale = resolveWardrobeDraftToModularOutfitUrls(sanitizedFemale, 'male');
  assert.equal(urlsMale.torsoUrl, null);
  assert.equal(urlsMale.legsUrl, null);
});

test('purchaseWardrobeCatalogItem validates CERCOIN balance and unlocks item idempotently', () => {
  const paidItem = getWardrobeCatalogItemById('face_eyes_espresso_doll')!;
  const paidPrice = getWardrobeCatalogItemPriceCercoin(paidItem);
  assert.ok(paidPrice > 5);

  const fail = purchaseWardrobeCatalogItem([], 5, paidItem.id);
  assert.equal(fail.ok, false);
  assert.ok(fail.errorMessage?.includes('CerCoins'));

  const ok = purchaseWardrobeCatalogItem([], paidPrice, paidItem.id);
  assert.equal(ok.ok, true);
  assert.equal(ok.alreadyOwned, false);
  assert.equal(ok.priceChargedCercoin, paidPrice);
  assert.equal(ok.nextCercoinBalance, 0);
  assert.ok(ok.nextOwnedIds.includes(paidItem.id));

  const already = purchaseWardrobeCatalogItem(
    ok.nextOwnedIds,
    ok.nextCercoinBalance,
    paidItem.id,
  );
  assert.equal(already.ok, true);
  assert.equal(already.alreadyOwned, true);
  assert.equal(already.priceChargedCercoin, 0);
});

test('resolveWardrobeGlassSurfaceMode defaults to 0% FPS smoked pseudo-glass on software/slow GPUs and frosted on fast hardware', () => {
  assert.equal(
    resolveWardrobeGlassSurfaceMode({
      preference: 'auto',
      isSoftwareGl: true,
      smoothedFrameMs: 12,
    }),
    'smoked_pseudo',
  );
  assert.equal(
    resolveWardrobeGlassSurfaceMode({
      preference: 'auto',
      isSoftwareGl: false,
      smoothedFrameMs: 24,
    }),
    'smoked_pseudo',
  );
  assert.equal(
    resolveWardrobeGlassSurfaceMode({
      preference: 'auto',
      isSoftwareGl: false,
      smoothedFrameMs: 14,
    }),
    'frosted_blur',
  );
  assert.equal(
    resolveWardrobeGlassSurfaceMode({
      preference: 'smoked_pseudo',
      isSoftwareGl: false,
      smoothedFrameMs: 10,
    }),
    'smoked_pseudo',
  );
});

test('All modular garment catalog items point exclusively to clean Blender /assets/outfit GLBs present on disk', () => {
  const preset = createSavedPresetFromDraft(
    { ...EMPTY_WARDROBE_DRAFT, topId: 'bl_bl_f_o2_top' },
    0,
    1700000000000,
  );
  assert.equal(preset.name, 'Look 1');
  assert.equal(preset.draft.topId, 'bl_bl_f_o2_top');

  const femalePresets = getVisibleBuiltInWardrobePresets('female');
  const malePresets = getVisibleBuiltInWardrobePresets('male');
  assert.equal(femalePresets.length, 5, 'Starter + 4 Female curated Blender looks');
  assert.equal(malePresets.length, 5, 'Starter + 4 Male curated Blender looks');

  for (const item of WARDROBE_STUDIO_ITEMS) {
    if (item.slot === 'body_shape') {
      assert.ok(item.bodyShape, `${item.id} must define a bodyShape morph & proportion profile`);
      assert.ok(item.bodyShape.heightScale >= 0.85 && item.bodyShape.heightScale <= 1.15);
      assert.ok(item.bodyShape.widthScale >= 0.85 && item.bodyShape.widthScale <= 1.15);
      if (item.bodyShape.baseDollGlbUrl) {
        const diskPath = path.join(process.cwd(), 'public', item.bodyShape.baseDollGlbUrl);
        assert.ok(fs.existsSync(diskPath), `Body shape GLB must exist on disk: ${diskPath}`);
      }
    } else if (item.slot === 'face_eyes') {
      assert.ok(item.eyeStyle, `${item.id} must define an eyeStyle spec`);
    } else if (item.slot === 'face_brows') {
      assert.ok(item.browStyle, `${item.id} must define a browStyle spec`);
    } else if (item.slot === 'face_lips') {
      assert.ok(item.lipStyle, `${item.id} must define a lipStyle spec`);
    } else if (
      item.slot === 'face_eyeshadow' ||
      item.slot === 'face_blush' ||
      item.slot === 'face_facepaint' ||
      item.slot === 'face_beard' ||
      item.slot === 'face_nose'
    ) {
      assert.ok(item.isStarterDefault || item.beautyOverlay || item.slot === 'face_nose');
    } else if (item.slot === 'style_anim') {
      assert.ok(
        item.animSet && item.animSet.clipCandidates.length > 0,
        `${item.id} must define a style_anim spec with clipCandidates`,
      );
    } else if (
      item.slot === 'style_dance' ||
      item.slot === 'style_pose' ||
      item.slot === 'style_action'
    ) {
      assert.ok(item.dancePose, `${item.id} must define a dancePose spec`);
    } else if (!item.isStarterDefault) {
      assert.ok(
        item.glbPath &&
          (/^\/assets\/outfit\/cerria_[a-z0-9_]+\.glb$/i.test(item.glbPath) ||
            /^\/assets\/outfit\/hair_extra\/[a-z0-9_]+\.glb$/i.test(item.glbPath)),
        `${item.id} must reference a clean modular /assets/outfit GLB (got ${item.glbPath})`,
      );
      const diskPath = path.join(process.cwd(), 'public', item.glbPath.split('#')[0]);
      assert.ok(fs.existsSync(diskPath), `GLB must exist on disk: ${diskPath}`);
    }
  }
});

test('Body Shape category makes all shapes free/owned, includes Male & Female Master Shapes, and stays orthogonal to Sets/Clothes', () => {
  const partFemale = partitionWardrobeCategoryItems('body_shape', [], 'all', 'featured', 'female');
  assert.equal(partFemale.owned.length, 11, 'All 11 Female/Unisex body shapes are free and owned');
  assert.equal(partFemale.owned[0].id, 'apparel_body_default_balanced');
  assert.equal(partFemale.shop.length, 0, 'No paid body shapes remain in Shop');

  const partMale = partitionWardrobeCategoryItems('body_shape', [], 'all', 'featured', 'male');
  assert.equal(partMale.owned.length, 11, 'All 11 Male/Unisex body shapes are free and owned');
  assert.ok(partMale.owned.some((i) => i.id === 'body_m_vtaper'));
  assert.ok(partMale.owned.some((i) => i.id === 'body_m_full_trapezoid'));

  const athletic = getWardrobeCatalogItemById('apparel_body_athletic_sculpt')!;
  const f01Set = getWardrobeCatalogItemById('bl_set_f_outfit01')!;
  const f02Top = getWardrobeCatalogItemById('bl_bl_f_o2_top')!;

  // Selecting a Full Set must NOT wipe the active Body Shape, and selecting a Body Shape must NOT wipe the Set
  let draft = applyItemSelectionToDraft(EMPTY_WARDROBE_DRAFT, athletic);
  assert.equal(draft.bodyShapeId, athletic.id);
  draft = applyItemSelectionToDraft(draft, f01Set);
  assert.equal(draft.setId, f01Set.id);
  assert.equal(draft.bodyShapeId, athletic.id, 'Full Set preserves Body Shape');

  // Selecting Top preserves Body Shape
  draft = applyItemSelectionToDraft(draft, f02Top);
  assert.equal(draft.topId, f02Top.id);
  assert.equal(draft.bodyShapeId, athletic.id);

  // Morph profile resolution
  const resolvedAthletic = resolveWardrobeDraftBodyShape(draft);
  assert.ok(resolvedAthletic.morphWeights.Shoulder_Width > 0.5);
  assert.ok(resolvedAthletic.widthScale > 1.0);

  // Sanitizing preserves free Body Shape
  const sanitized = sanitizeDraftToOwnedOnly(draft, [f02Top.id], 'female');
  assert.equal(sanitized.bodyShapeId, athletic.id);
  assert.ok(resolveWardrobeDraftBodyShape(sanitized).widthScale > 1.0);
});

test('Server-authoritative wardrobe purchase catalog matches every paid client item & rejects tampered/invalid requests', async () => {
  const savedSecret = process.env.WARDROBE_SIGNING_SECRET;
  process.env.WARDROBE_SIGNING_SECRET = 'test-wardrobe-signing-secret';
  try {
  for (const item of WARDROBE_STUDIO_ITEMS) {
    if (!item.isStarterDefault && item.priceCerbuck > 0) {
      const serverEntry = WARDROBE_SERVER_CATALOG[item.id];
      assert.ok(serverEntry, `Paid item ${item.id} must exist in WARDROBE_SERVER_CATALOG`);
      assert.equal(
        serverEntry.priceCercoin,
        convertWardrobeCerbuckPriceToCercoin(item.priceCerbuck),
        `Server CERCOIN price must match converted catalog price for ${item.id}`,
      );
      assert.equal(serverEntry.slot, item.slot);
    }
  }

  const badAcct = await handleWardrobePurchaseRequest({ accountId: '!!bad', itemId: 'apparel_body_athletic_sculpt' });
  assert.equal(badAcct.status, 400);

  const badItem = await handleWardrobePurchaseRequest({ accountId: 'HbVwrW52TehEpMSdwp6V3FY7MH2mQqoRuQRaTfMmRZwd', itemId: 'hacked_free_item' });
  assert.equal(badItem.status, 404);

  const sig1 = signWardrobeEntitlementReceipt({
    accountId: 'HbVwrW52TehEpMSdwp6V3FY7MH2mQqoRuQRaTfMmRZwd',
    itemId: 'apparel_body_athletic_sculpt',
    priceCercoin: 50,
    issuedAtIso: '2026-11-20T00:00:00.000Z',
  });
  const sig2 = signWardrobeEntitlementReceipt({
    accountId: 'HbVwrW52TehEpMSdwp6V3FY7MH2mQqoRuQRaTfMmRZwd',
    itemId: 'apparel_body_athletic_sculpt',
    priceCercoin: 0,
    issuedAtIso: '2026-11-20T00:00:00.000Z',
  });
  assert.equal(sig1.length, 64);
  assert.notEqual(sig1, sig2, 'HMAC receipt must bind price and item tamper-evidently');
  } finally {
    if (savedSecret === undefined) delete process.env.WARDROBE_SIGNING_SECRET;
    else process.env.WARDROBE_SIGNING_SECRET = savedSecret;
  }
});

test('classifyDefaultAvatarSlotFromMeshName matches Blitz NewPlayer & NPC garments + outlines while protecting BaseDoll skin', () => {
  // Male New Player & NPC defaults + runtime outline shells
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_Male_NewPlayer_Top'), 'torso');
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_Male_NewPlayer_Top_Outline'), 'torso');
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_Male_Outfit01_Top_Mesh'), 'torso');
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_Male_Outfit01_Legs_Mesh'), 'legs');
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_Male_Outfit01_Shoes_Mesh'), 'feet');
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_Male_Outfit01_Hair_Mesh'), 'hair');

  // Female New Player & NPC defaults + runtime outline shells
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_NewPlayer_Top'), 'torso');
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_Outfit_BlackHalterTop_Mesh'), 'torso');
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_Outfit_BlackChainSkirt_Mesh'), 'legs');
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_Outfit_BlackHeels_Mesh'), 'feet');
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_Outfit_Heels_Instep_Mesh'), 'feet');
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_Hair_LongWave_Mesh'), 'hair');
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_Outfit02_Trousers_Mesh'), 'legs');
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_Outfit03_Shorts_Mesh'), 'legs');
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_Female_Outfit04_Top_Mesh'), 'torso');
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_Acc_Hands_Mesh'), 'hands');
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_Acc_Necklace_Mesh'), 'neck');

  // BaseDoll & skin meshes must NEVER be hidden or extracted as clothing
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_BaseDoll_Male_Mesh'), null);
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_BaseDoll_Female_Mesh'), null);
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_BaseDoll_Male_BodySkin'), null);
  assert.equal(classifyDefaultAvatarSlotFromMeshName('Blitz_BaseDoll_Female_BodySkin_Outline'), null);
  assert.equal(classifyDefaultAvatarSlotFromMeshName('torso_skin'), null);
  assert.equal(classifyDefaultAvatarSlotFromMeshName('head_101'), null);
});

test('Face categories (Eyes, Brows, Lips) partition Free Owned vs Shop, stay orthogonal to outfits, and keep clean UV bounds', () => {
  for (const slot of ['face_eyes', 'face_brows', 'face_lips'] as const) {
    const part = partitionWardrobeCategoryItems(slot, [], 'all', 'featured', 'female');
    assert.equal(part.owned.length, 3, `${slot} has 3 free/starter owned options`);
    assert.equal(part.shop.length, 3, `${slot} has 3 premium shop options`);
  }

  const sapphireEyes = getWardrobeCatalogItemById('face_eyes_sapphire_sky')!;
  const sharpBrows = getWardrobeCatalogItemById('face_brows_sharp_noir')!;
  const cherryLips = getWardrobeCatalogItemById('face_lips_cherry_gloss')!;
  const f01Set = getWardrobeCatalogItemById('bl_set_f_outfit01')!;

  let draft = applyItemSelectionToDraft(EMPTY_WARDROBE_DRAFT, f01Set);
  draft = applyItemSelectionToDraft(draft, sapphireEyes);
  draft = applyItemSelectionToDraft(draft, sharpBrows);
  draft = applyItemSelectionToDraft(draft, cherryLips);

  assert.equal(draft.setId, f01Set.id);
  assert.equal(draft.eyeStyleId, sapphireEyes.id);
  assert.equal(draft.browStyleId, sharpBrows.id);
  assert.equal(draft.lipStyleId, cherryLips.id);

  const faceProfile = resolveWardrobeDraftFaceCustomization(draft);
  assert.equal(faceProfile.eyeStyle?.irisOuterHex, '#1d4ed8');
  assert.equal(faceProfile.browStyle?.shape, 'sharp_angle');
  assert.equal(faceProfile.lipStyle?.shape, 'gloss_plump');

  // Unowned paid face styles are collected for Try-On checkout and stripped on sanitize, while free Sapphire Eyes persist!
  const unowned = collectUnownedItemsInDraft(draft, [], 'female').map((i) => i.id);
  assert.ok(unowned.includes(sharpBrows.id));
  assert.ok(unowned.includes(cherryLips.id));
  assert.ok(!unowned.includes(sapphireEyes.id), 'Free Ocean Sapphire eyes are owned by default');

  const sanitized = sanitizeDraftToOwnedOnly(draft, [], 'female');
  assert.equal(sanitized.eyeStyleId, sapphireEyes.id, 'Free owned eye style persists on commit');
  assert.equal(sanitized.browStyleId, null, 'Unowned paid brow is stripped on commit');
  assert.equal(sanitized.lipStyleId, null, 'Unowned paid lip is stripped on commit');

  const nosePart = partitionWardrobeCategoryItems('face_nose', [], 'all', 'featured', 'female');
  assert.equal(nosePart.owned.length, 6, 'All 6 nose styles are free/starter owned options');

  // Test face fine-tuning resolution and clamping
  const tunedDraft: WardrobeOutfitDraft = {
    ...EMPTY_WARDROBE_DRAFT,
    lipScale: 0.85,
    lipOffsetY: 2.5,
    eyeSpacing: 4.0,
    eyeTiltDeg: 3.5,
    eyeScale: 1.1,
    browOffsetY: -1.5,
    browTiltDeg: 4.0,
    noseStyleId: 'face_nose_button',
    headScale: 0.92,
  };
  const resolvedTuning = resolveWardrobeDraftFaceCustomization(tunedDraft).tuning;
  assert.ok(resolvedTuning, 'Tuning profile must be present');
  assert.equal(resolvedTuning.lipScale, 0.85);
  assert.equal(resolvedTuning.lipOffsetY, 2.5);
  assert.equal(resolvedTuning.eyeSpacing, 4.0);
  assert.equal(resolvedTuning.eyeTiltDeg, 3.5);
  assert.equal(resolvedTuning.eyeScale, 1.1);
  assert.equal(resolvedTuning.browOffsetY, -1.5);
  assert.equal(resolvedTuning.browTiltDeg, 4.0);
  assert.equal(resolvedTuning.noseStyleId, 'face_nose_button');
  assert.equal(resolvedTuning.headScale, 0.92);
  assert.equal(resolveWardrobeDraftBodyShape(tunedDraft).headScale, 0.92);

  // Verify strict aesthetic clamping on extreme out-of-bounds values
  const extremeDraft: WardrobeOutfitDraft = {
    ...EMPTY_WARDROBE_DRAFT,
    lipScale: 0.1,
    lipOffsetY: 99,
    eyeSpacing: 50,
    eyeTiltDeg: -45,
    eyeScale: 3.0,
    browOffsetY: -99,
    browTiltDeg: 80,
    headScale: 0.4,
  };
  const clamped = resolveWardrobeDraftFaceCustomization(extremeDraft).tuning!;
  assert.equal(clamped.lipScale, 0.72);
  assert.equal(clamped.lipOffsetY, 6);
  assert.equal(clamped.eyeSpacing, 10);
  assert.equal(clamped.eyeTiltDeg, -8);
  assert.equal(clamped.eyeScale, 1.22);
  assert.equal(clamped.browOffsetY, -7);
  assert.equal(clamped.browTiltDeg, 12);
  assert.equal(clamped.headScale, 0.78);
  assert.equal(resolveWardrobeDraftBodyShape(extremeDraft).headScale, 0.78);

  // Verify non-overlapping 1024x1024 UV clear regions (lips <= nose <= eyes <= brows) for both genders
  for (const gender of ['male', 'female'] as const) {
    const uv = getBlitzFaceUvCalibration(gender);
    const lipBottom = uv.lipClearRect.y + uv.lipClearRect.h;
    const noseTop = uv.noseClearRect.y;
    const noseBottom = uv.noseClearRect.y + uv.noseClearRect.h;
    const eyeTop = uv.eyeClearRect.y;
    const eyeBottom = uv.eyeClearRect.y + uv.eyeClearRect.h;
    const browTop = uv.browClearRect.y;
    assert.ok(lipBottom <= noseTop, `${gender} lips clear rect must stay below nose`);
    assert.ok(noseBottom <= eyeTop, `${gender} nose clear rect must stay below eyes`);
    assert.ok(eyeBottom <= browTop, `${gender} eye clear rect must not overlap brow clear rect`);
    assert.ok(
      uv.eyeLeftClearRect.x + uv.eyeLeftClearRect.w < uv.eyeRightClearRect.x,
      `${gender} left & right eye clear rects must preserve center nose bridge`,
    );
  }
});

test('Style Animation Sets, Dance Poses & Saved Character gender partition Owned vs Shop and resolve cleanly', () => {
  const animPart = partitionWardrobeCategoryItems('style_anim', [], 'all', 'featured', 'female');
  assert.equal(animPart.owned.length, 3, '3 free/starter animation sets owned by default');
  assert.equal(animPart.shop.length, 5, '5 premium animation sets in Shop');

  const dancePart = partitionWardrobeCategoryItems('style_dance', [], 'all', 'featured', 'male');
  assert.equal(dancePart.owned.length, 4, '4 free/starter dance/emote poses owned by default');
  assert.equal(dancePart.shop.length, 3, '3 premium dance/emote poses in Shop');

  const freeRunwayAnim = getWardrobeCatalogItemById('style_anim_runway')!;
  const paidIdolAnim = getWardrobeCatalogItemById('style_anim_energetic')!;
  const freeGrooveDance = getWardrobeCatalogItemById('style_dance_groove')!;
  const paidHipHopDance = getWardrobeCatalogItemById('style_dance_hiphop')!;

  let draft = applyItemSelectionToDraft(EMPTY_WARDROBE_DRAFT, freeRunwayAnim);
  draft = applyItemSelectionToDraft(draft, freeGrooveDance);
  assert.equal(draft.animSetId, freeRunwayAnim.id);
  assert.equal(draft.dancePoseId, freeGrooveDance.id);

  const freeResolved = resolveWardrobeDraftAnimStyle(draft);
  assert.equal(freeResolved.danceKind, 'groove');
  assert.ok(freeResolved.tempoBpm > 0);
  assert.ok(freeResolved.clipCandidates.length > 0);

  // Free owned Style items survive sanitizeDraftToOwnedOnly
  const sanitizedFree = sanitizeDraftToOwnedOnly(draft, [], 'female');
  assert.equal(sanitizedFree.animSetId, freeRunwayAnim.id);
  assert.equal(sanitizedFree.dancePoseId, freeGrooveDance.id);

  assert.equal(EMPTY_WARDROBE_DRAFT.animSetId, DEFAULT_WARDROBE_ANIM_SET_ID);
  const defaultAnimResolved = resolveWardrobeDraftAnimStyle(EMPTY_WARDROBE_DRAFT);
  assert.equal(
    defaultAnimResolved.externalAnimGlbUrl,
    '/assets/animations/sets/985C99B7__idle_01.glb',
  );
  assert.equal(
    defaultAnimResolved.walkGlbUrl,
    '/assets/animations/sets/985C99B7__walk_01.glb',
  );
  assert.equal(
    defaultAnimResolved.runGlbUrl,
    '/assets/animations/sets/985C99B7__run_01.glb',
  );
  assert.equal(
    defaultAnimResolved.sitGlbUrl,
    '/assets/animations/sets/985C99B7__sit_01_m.glb',
  );

  // Paid unowned Style items show up in Try-On Preview and strip back to Classic Core default on sanitize
  let paidDraft = applyItemSelectionToDraft(draft, paidIdolAnim);
  paidDraft = applyItemSelectionToDraft(paidDraft, paidHipHopDance);
  const unownedIds = collectUnownedItemsInDraft(paidDraft, [], 'male').map((i) => i.id);
  assert.ok(unownedIds.includes(paidIdolAnim.id));
  assert.ok(unownedIds.includes(paidHipHopDance.id));

  const sanitizedPaid = sanitizeDraftToOwnedOnly(paidDraft, [], 'male');
  assert.equal(sanitizedPaid.animSetId, DEFAULT_WARDROBE_ANIM_SET_ID);
  assert.equal(sanitizedPaid.dancePoseId, null);

  // Saved Character preserves active gender along with complete draft
  const savedChar = createSavedPresetFromDraft(draft, 0, 1700000001000, 'female');
  assert.equal(savedChar.gender, 'female');
  assert.equal(savedChar.draft.animSetId, freeRunwayAnim.id);
  assert.equal(savedChar.draft.dancePoseId, freeGrooveDance.id);
});

test('New Female Player master base & 5 modular outfits are free/owned in Wardrobe and classify lowercase blitz_* slots cleanly', () => {
  const newFemaleBaseDisk = path.join(process.cwd(), 'public/assets/avatars/new-female-player.glb');
  assert.ok(fs.existsSync(newFemaleBaseDisk), 'public/assets/avatars/new-female-player.glb must exist');

  const expectedIds = [
    'new_player_f_top_ringer',
    'new_player_f_top_halter',
    'new_player_f_bottoms_skirt',
    'new_player_f_shoes_sneakers',
    'new_player_f_hair_clipit',
  ] as const;

  let draft = { ...EMPTY_WARDROBE_DRAFT };
  for (const id of expectedIds) {
    const item = getWardrobeCatalogItemById(id);
    assert.ok(item, `Missing wardrobe catalog item ${id}`);
    assert.equal(item.gender, 'female');
    assert.equal(item.priceCerbuck, 0);
    assert.equal(item.isStarterDefault, false);
    assert.ok(item.glbPath && fs.existsSync(path.join(process.cwd(), 'public', item.glbPath)));
    draft = applyItemSelectionToDraft(draft, item);
  }

  // Last selected top is Atasan Halter Hitam, paired with Skirt, Sneakers, and Clip-It Hair
  assert.equal(draft.topId, 'new_player_f_top_halter');
  assert.equal(draft.bottomsId, 'new_player_f_bottoms_skirt');
  assert.equal(draft.shoesId, 'new_player_f_shoes_sneakers');
  assert.equal(draft.hairId, 'new_player_f_hair_clipit');

  // All 5 are free/owned so zero unowned locks and sanitize preserves them
  assert.equal(collectUnownedItemsInDraft(draft, [], 'female').length, 0);
  const sanitized = sanitizeDraftToOwnedOnly(draft, [], 'female');
  assert.equal(sanitized.topId, 'new_player_f_top_halter');
  const urls = resolveWardrobeDraftToModularOutfitUrls(sanitized, 'female');
  assert.equal(
    urls.torsoUrl,
    '/assets/outfit/cerria_torso_black_halter_top_o1_f.glb',
  );
  assert.equal(
    urls.legsUrl,
    '/assets/outfit/cerria_legs_black_belted_miniskirt_starter_f.glb',
  );
  assert.equal(
    urls.feetUrl,
    '/assets/outfit/cerria_feet_white_sneakers_starter_f.glb',
  );
  assert.equal(
    urls.hairUrl,
    '/assets/outfit/cerria_hair_clip_starter_f.glb',
  );

  // Lowercase blitz_* mesh names inside new-female-player.glb & modular outfit GLBs classify cleanly
  assert.equal(classifyDefaultAvatarSlotFromMeshName('blitz_BaseDoll_Female_Mesh'), null);
  assert.equal(classifyDefaultAvatarSlotFromMeshName('blitz_BaseDoll_Female_Mesh_Outline'), null);
  assert.equal(classifyDefaultAvatarSlotFromMeshName('torso_blitz_NewPlayer_Top_Mesh'), 'torso');
  assert.equal(classifyDefaultAvatarSlotFromMeshName('torso_blitz_Outfit_BlackHalterTop_Mesh_Outline'), 'torso');
  assert.equal(classifyDefaultAvatarSlotFromMeshName('legs_blitz_NewPlayer_Skirt_Mesh'), 'legs');
  assert.equal(classifyDefaultAvatarSlotFromMeshName('feet_blitz_NewPlayer_Shoes_Mesh'), 'feet');
  assert.equal(classifyDefaultAvatarSlotFromMeshName('hair_blitz_Hair_ClipIt_Mesh'), 'hair');
});

test('explicit RESPITE shelf price marks a Nadia-store SBT item', () => {
  const sbtItem: WardrobeCatalogItem = {
    id: 'test_sbt_item',
    slot: 'top',
    gender: 'female',
    name: 'Test Couture Top',
    subtitle: '',
    collection: '',
    priceCerbuck: 0,
    priceRespite: 12,
    isStarterDefault: false,
    glbPath: null,
    swatchGradient: ['#101010', '#202020'],
    accentHex: '#404040',
  };
  assert.equal(getWardrobeCatalogItemCurrency(sbtItem), 'RESPITE');
  assert.equal(getWardrobeCatalogItemPriceRespite(sbtItem), 12);
  const cercoinsItem: WardrobeCatalogItem = { ...sbtItem, id: 'test_cercoins_item', priceRespite: undefined, priceCerbuck: 20, name: 'Plain Top' };
  assert.equal(getWardrobeCatalogItemCurrency(cercoinsItem), 'CERCOIN');
  assert.equal(getWardrobeCatalogItemPriceRespite(cercoinsItem), 0);
});

test('New Male Player master base, Male Body Shapes, Beauty catalog (403+), and Style Animations catalog (134+) exist on disk', () => {
  assert.ok(fs.existsSync(path.join(process.cwd(), 'public/assets/avatars/new-male-player.glb')));
  for (const maleShape of [
    'male-vtaper.glb',
    'male-athletic.glb',
    'male-trapezoid.glb',
    'male-full-trapezoid.glb',
    'male-rectangle.glb',
  ]) {
    assert.ok(
      fs.existsSync(path.join(process.cwd(), 'public/assets/avatars', maleShape)),
      `Missing male body shape GLB: ${maleShape}`,
    );
  }

  const beautyCatalogPath = path.join(process.cwd(), 'public/assets/beauty/catalog.json');
  assert.ok(fs.existsSync(beautyCatalogPath), 'Beauty catalog.json must exist');
  const beautyJson = JSON.parse(fs.readFileSync(beautyCatalogPath, 'utf-8')) as {
    total: number;
    counts: Record<string, number>;
    items: Array<{ id: string; f?: { url: string }; m?: { url: string }; thumbUrl?: string }>;
  };
  // Launch diet (owner decision, 30 Nov 2026): beauty catalog carries the
  // launch core — per category 5 free + 5 CerCoins + 10 Nadia-store SBT
  // (RESPITE) items; the rest is archived off-bundle.
  assert.equal(beautyJson.total, 148, `Expected 148 beauty items, got ${beautyJson.total}`);
  assert.equal(beautyJson.counts.eyes, 20);
  assert.equal(beautyJson.counts.brows, 20);
  assert.equal(beautyJson.counts.lips, 20);
  assert.equal(beautyJson.counts.eyeshadow, 20);
  assert.equal(beautyJson.counts.blush, 20);
  // Spot check first 10 files exist on disk
  for (const it of beautyJson.items.slice(0, 10)) {
    const checkUrl = it.f?.url ?? it.m?.url;
    assert.ok(checkUrl && fs.existsSync(path.join(process.cwd(), 'public', checkUrl)));
  }

  const animCatalogPath = path.join(process.cwd(), 'public/assets/animations/catalog.json');
  assert.ok(fs.existsSync(animCatalogPath), 'Animations catalog.json must exist');
  const animJson = JSON.parse(fs.readFileSync(animCatalogPath, 'utf-8')) as {
    total: number;
    counts: Record<string, number>;
    items: Array<{
      id: string;
      category?: string;
      glbPath: string;
      initiateGlbPath?: string;
      receiveGlbPath?: string;
    }>;
  };
  // Launch diet (owner decision, 30 Nov 2026): animations catalog carries
  // the launch core — per category/gender 5 free + 5 CerCoins + 10
  // Nadia-store SBT (RESPITE) items, with the default anim set and the
  // NPC-togetherness paired animations always kept; rest archived.
  assert.equal(animJson.total, 148, `Expected 148 style animations, got ${animJson.total}`);
  assert.equal(animJson.counts.anim_set, 60, `Expected 60 full 4-state anim sets, got ${animJson.counts.anim_set}`);
  assert.equal(animJson.counts.dance, 20);
  assert.equal(animJson.counts.action, 20);
  assert.equal(animJson.counts.pose, 20);
  assert.equal(animJson.counts.paired, 28, `Expected 28 paired animations, got ${animJson.counts.paired}`);
  for (const it of animJson.items.slice(0, 10)) {
    assert.ok(fs.existsSync(path.join(process.cwd(), 'public', it.glbPath)));
  }
  const pairedItems = animJson.items.filter((x) => x.category === 'paired');
  assert.equal(pairedItems.length, 28);
  for (const p of pairedItems) {
    assert.ok(
      p.initiateGlbPath && fs.existsSync(path.join(process.cwd(), 'public', p.initiateGlbPath)),
      `Missing initiate GLB ${p.initiateGlbPath}`,
    );
    assert.ok(
      p.receiveGlbPath && fs.existsSync(path.join(process.cwd(), 'public', p.receiveGlbPath)),
      `Missing receive GLB ${p.receiveGlbPath}`,
    );
  }

  const uwCatalogPath = path.join(process.cwd(), 'public/assets/underwear/catalog.json');
  assert.ok(fs.existsSync(uwCatalogPath), 'Underwear catalog.json must exist');
  const uwJson = JSON.parse(fs.readFileSync(uwCatalogPath, 'utf-8')) as {
    total: number;
    counts: Record<string, number>;
    items: Array<{ id: string; uv: { url: string }; thumbUrl?: string | null }>;
  };
  assert.equal(uwJson.total, 40, `Expected 40 underwear/corewear items, got ${uwJson.total}`);
  assert.equal(uwJson.counts.female, 20);
  assert.equal(uwJson.counts.male, 20);
  for (const it of uwJson.items) {
    assert.ok(fs.existsSync(path.join(process.cwd(), 'public', it.uv.url)), `Missing ${it.uv.url}`);
    if (it.thumbUrl) {
      assert.ok(
        fs.existsSync(path.join(process.cwd(), 'public', it.thumbUrl)),
        `Missing ${it.thumbUrl}`,
      );
    }
  }
});

test('Underwear slot selection supports underwear + corewear layering and bare outer toggle', () => {
  const sampleUw: WardrobeCatalogItem = {
    id: 'uw_underwear_f_5d1ae180',
    slot: 'underwear',
    underwearSubSlot: 'underwear',
    gender: 'female',
    name: 'Blitz Basic White Bra & Briefs',
    subtitle: 'Bra Set',
    collection: 'Underwear · Essentials',
    priceCerbuck: 0,
    isStarterDefault: false,
    glbPath: null,
    swatchGradient: ['#fda4af', '#9f1239'],
    accentHex: '#fda4af',
  };
  const sampleCore: WardrobeCatalogItem = {
    ...sampleUw,
    id: 'uw_corewear_f_15463e19',
    underwearSubSlot: 'corewear',
    name: 'Blitz Burgundy Lace Bustier',
    subtitle: 'Bustier',
  };
  const starterNone = WARDROBE_STUDIO_ITEMS.find((i) => i.id === 'underwear_none')!;
  assert.ok(starterNone, 'underwear_none starter default must exist');

  let draft: WardrobeOutfitDraft = { ...EMPTY_WARDROBE_DRAFT, hideOuterForUnderwear: true };
  draft = applyItemSelectionToDraft(draft, sampleUw);
  assert.equal(draft.underwearId, sampleUw.id);
  assert.equal(draft.corewearId, null);

  draft = applyItemSelectionToDraft(draft, sampleCore);
  assert.equal(draft.underwearId, sampleUw.id);
  assert.equal(draft.corewearId, sampleCore.id);

  // Equipping an outer Top automatically restores outer clothes visibility
  const anyTop = WARDROBE_STUDIO_ITEMS.find((i) => i.slot === 'top' && !i.isStarterDefault)!;
  draft = applyItemSelectionToDraft(draft, anyTop);
  assert.equal(draft.hideOuterForUnderwear, false);

  // Selecting starter "Bare / None" clears both underwear & corewear and removes baked base underwear
  draft = applyItemSelectionToDraft(draft, starterNone);
  assert.equal(draft.underwearId, null);
  assert.equal(draft.corewearId, null);
  assert.equal(draft.hideBaseUnderwear, true);

  // Clicking "Bare / None" again restores default baked base underwear
  draft = applyItemSelectionToDraft(draft, starterNone);
  assert.equal(draft.hideBaseUnderwear, false);
});

test('shouldFlipWardrobeThumbY flips glTF UV beauty thumbnails upright without flipping underwear or procedural previews', () => {
  assert.equal(
    shouldFlipWardrobeThumbY({ thumbUrl: '/assets/beauty/eyes/12F06D23_t.webp' }),
    true,
  );
  assert.equal(
    shouldFlipWardrobeThumbY({ thumbUrl: '/assets/beauty/lips/105FDB_t.webp', thumbFlipY: true }),
    true,
  );
  assert.equal(
    shouldFlipWardrobeThumbY({ thumbUrl: '/assets/beauty/beard/28124C01_t.webp' }),
    true,
  );
  assert.equal(
    shouldFlipWardrobeThumbY({ thumbUrl: '/assets/underwear/thumbs/5D1AE180_t.webp' }),
    false,
  );
  assert.equal(shouldFlipWardrobeThumbY({ thumbUrl: null }), false);
  assert.equal(
    shouldFlipWardrobeThumbY({ thumbUrl: '/assets/beauty/eyes/custom_upright.webp', thumbFlipY: false }),
    false,
  );
});

test('hideBaseBra ("No Bra") & hideBaseUnderwear remain allowed when clothed in public, and enforcePublicModestyOnDraft prevents nudity for female and male', () => {
  const anyFemaleTop = WARDROBE_STUDIO_ITEMS.find(
    (i) => i.slot === 'top' && i.gender === 'female' && !i.isStarterDefault,
  )!;
  const anyFemaleBottoms = WARDROBE_STUDIO_ITEMS.find(
    (i) => i.slot === 'bottoms' && i.gender === 'female' && !i.isStarterDefault,
  )!;
  assert.ok(anyFemaleTop, 'female top item must exist');
  assert.ok(anyFemaleBottoms, 'female bottoms item must exist');

  // 1. Toggling No Bra persists across equipping an outer top/outfit
  let draft: WardrobeOutfitDraft = { ...EMPTY_WARDROBE_DRAFT, hideBaseBra: true };
  draft = applyItemSelectionToDraft(draft, anyFemaleTop);
  assert.equal(draft.hideBaseBra, true);
  assert.equal(draft.hideOuterForUnderwear, false);

  // 2a. When ONLY a top is attached (no bottoms), hideBaseBra is allowed for the attached top,
  //     while hideBaseUnderwear automatically resets to false so the avatar wears underwear in public
  const topOnlyFemaleSanitized = sanitizeDraftToOwnedOnly(
    { ...draft, hideBaseUnderwear: true, hideBaseBra: true },
    [anyFemaleTop.id],
    'female',
  );
  assert.equal(topOnlyFemaleSanitized.hideBaseBra, true);
  assert.equal(topOnlyFemaleSanitized.hideBaseUnderwear, false);

  // 2b. When ONLY bottoms are attached (no top), hideBaseUnderwear is allowed for the attached bottoms,
  //     while hideBaseBra automatically resets to false so the avatar wears a bra in public
  const bottomsOnlyFemaleSanitized = sanitizeDraftToOwnedOnly(
    {
      ...EMPTY_WARDROBE_DRAFT,
      bottomsId: anyFemaleBottoms.id,
      hideBaseUnderwear: true,
      hideBaseBra: true,
    },
    [anyFemaleBottoms.id],
    'female',
  );
  assert.equal(bottomsOnlyFemaleSanitized.hideBaseBra, false);
  assert.equal(bottomsOnlyFemaleSanitized.hideBaseUnderwear, true);

  // 2c. When BOTH top and bottoms are attached, both hideBaseBra & hideBaseUnderwear survive sanitization
  const clothedFemaleSanitized = sanitizeDraftToOwnedOnly(
    {
      ...draft,
      bottomsId: anyFemaleBottoms.id,
      hideBaseUnderwear: true,
      hideBaseBra: true,
    },
    [anyFemaleTop.id, anyFemaleBottoms.id],
    'female',
  );
  assert.equal(clothedFemaleSanitized.hideBaseBra, true);
  assert.equal(clothedFemaleSanitized.hideBaseUnderwear, true);
  const clothedFaceProfile = resolveWardrobeDraftFaceCustomization(
    clothedFemaleSanitized,
    'female',
    { enforcePublicModesty: true },
  );
  assert.equal(clothedFaceProfile.hideBaseBra, true);
  assert.equal(clothedFaceProfile.hideBaseUnderwear, true);

  // 2d. When neither top nor bottoms are attached (or unowned try-on top is stripped on exit to public map),
  //     both base bra and base underwear are automatically worn in public
  const unequippedFemaleSanitized = sanitizeDraftToOwnedOnly(
    { ...draft, hideBaseUnderwear: true, hideBaseBra: true },
    [],
    'female',
  );
  assert.equal(unequippedFemaleSanitized.topId, null);
  assert.equal(unequippedFemaleSanitized.bottomsId, null);
  assert.equal(unequippedFemaleSanitized.hideBaseBra, false);
  assert.equal(unequippedFemaleSanitized.hideBaseUnderwear, false);

  // 3. When outer clothes are hidden in public (hideOuterForUnderwear: true) without covering underwear/corewear,
  //    female must NOT be bare/topless or bottomless in public
  const bareFemalePublic = enforcePublicModestyOnDraft(
    {
      ...EMPTY_WARDROBE_DRAFT,
      hideOuterForUnderwear: true,
      hideBaseUnderwear: true,
      hideBaseBra: true,
    },
    'female',
  );
  assert.equal(bareFemalePublic.hideBaseUnderwear, false);
  assert.equal(bareFemalePublic.hideBaseBra, false);

  // 4. Even if an unowned/stripped underwearId was previewed with hideOuterForUnderwear: true,
  //    sanitizeDraftToOwnedOnly restores base underwear & bra so female avatar isn't naked in public
  const strippedPreviewPublic = sanitizeDraftToOwnedOnly(
    {
      ...EMPTY_WARDROBE_DRAFT,
      underwearId: 'unowned_bikini_999',
      hideOuterForUnderwear: true,
      hideBaseUnderwear: true,
      hideBaseBra: true,
    },
    [],
    'female',
  );
  assert.equal(strippedPreviewPublic.underwearId, null);
  assert.equal(strippedPreviewPublic.hideBaseUnderwear, false);
  assert.equal(strippedPreviewPublic.hideBaseBra, false);

  // 5. Male must never be naked in public when hideOuterForUnderwear: true without owned underwear,
  //    and hideBaseBra always normalizes to false for male avatars
  const bareMalePublic = enforcePublicModestyOnDraft(
    {
      ...EMPTY_WARDROBE_DRAFT,
      hideOuterForUnderwear: true,
      hideBaseUnderwear: true,
      hideBaseBra: true,
    },
    'male',
  );
  assert.equal(bareMalePublic.hideBaseUnderwear, false);
  assert.equal(bareMalePublic.hideBaseBra, false);

  // Male wearing outer clothes may hide base underwear so tight outfits/shorts don't show base briefs
  const clothedMaleSanitized = sanitizeDraftToOwnedOnly(
    {
      ...EMPTY_WARDROBE_DRAFT,
      hideOuterForUnderwear: false,
      hideBaseUnderwear: true,
      hideBaseBra: true,
    },
    [],
    'male',
  );
  assert.equal(clothedMaleSanitized.hideBaseUnderwear, true);
  assert.equal(clothedMaleSanitized.hideBaseBra, false);

  // 6. New player & default male avatar uses Blitz Silver Branded Boxers (uw_underwear_m_6d78c756)
  const newPlayerMaleProfile = resolveWardrobeDraftFaceCustomization(
    EMPTY_WARDROBE_DRAFT,
    'male',
    { enforcePublicModesty: true },
  );
  assert.equal(DEFAULT_MALE_UNDERWEAR_ITEM_ID, 'uw_underwear_m_6d78c756');
  assert.deepEqual(newPlayerMaleProfile.underwearOverlay, DEFAULT_MALE_UNDERWEAR_OVERLAY);

  // When male hides base underwear while clothed, no underwear overlay is applied
  const clothedMaleNoUnderwearProfile = resolveWardrobeDraftFaceCustomization(
    clothedMaleSanitized,
    'male',
    { enforcePublicModesty: true },
  );
  assert.equal(clothedMaleNoUnderwearProfile.underwearOverlay, null);
  assert.equal(clothedMaleNoUnderwearProfile.hideBaseUnderwear, true);

  // When male hides outer clothes in public without custom underwear, default Blitz Silver Branded Boxers is restored
  const bareMalePublicProfile = resolveWardrobeDraftFaceCustomization(
    {
      ...EMPTY_WARDROBE_DRAFT,
      hideOuterForUnderwear: true,
      hideBaseUnderwear: true,
    },
    'male',
    { enforcePublicModesty: true },
  );
  assert.deepEqual(bareMalePublicProfile.underwearOverlay, DEFAULT_MALE_UNDERWEAR_OVERLAY);
  assert.equal(bareMalePublicProfile.hideBaseUnderwear, false);

  // 7. Male and Female characters use distinct per-gender storage keys so customizing one never pollutes the other
  const maleKey = getWardrobeDraftStorageKey('player1', 'male');
  const femaleKey = getWardrobeDraftStorageKey('player1', 'female');
  assert.notEqual(maleKey, femaleKey);
  assert.equal(maleKey, 'bb_wardrobe_outfit_draft_v2:player1:male');
  assert.equal(femaleKey, 'bb_wardrobe_outfit_draft_v2:player1:female');
});

test('ensurePerRigUniqueSkinMaterials isolates blitz_Mask_* materials per rig so Storefront Try-On never mutates the live in-game avatar skin texture', () => {
  const baseSkinTex = new THREE.Texture();
  baseSkinTex.name = 'BaseSkinAtlas';
  const sharedHeadMat = new THREE.MeshStandardMaterial({
    name: 'Blitz_Mask_Head',
    map: baseSkinTex,
  });
  const sharedTorsoMat = new THREE.MeshStandardMaterial({
    name: 'Blitz_Mask_Torso',
    map: baseSkinTex,
  });

  // Template scene (simulating cached playerFemaleGlb / playerMaleGlb)
  const templateScene = new THREE.Group();
  const templateMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), [
    sharedHeadMat,
    sharedTorsoMat,
  ]);
  templateScene.add(templateMesh);

  // Clone 1: Live in-game public avatar rig (shares material array/instances initially like SkeletonUtils.clone)
  const inGameRigRoot = templateScene.clone(true);
  // Clone 2: Storefront Try-On avatar rig (e.g. trying on owned "Warm Hazel" eyes in Glow Studio)
  const tryOnRigRoot = templateScene.clone(true);

  const inGameMats = ensurePerRigUniqueSkinMaterials(inGameRigRoot);
  const tryOnMats = ensurePerRigUniqueSkinMaterials(tryOnRigRoot);

  assert.equal(inGameMats.length, 2);
  assert.equal(tryOnMats.length, 2);
  assert.notEqual(inGameMats[0], tryOnMats[0]);
  assert.notEqual(inGameMats[1], tryOnMats[1]);
  assert.notEqual(inGameMats[0], sharedHeadMat);
  assert.notEqual(tryOnMats[0], sharedHeadMat);

  // Mutating the Try-On rig's face/skin texture (e.g. applying Warm Hazel eyes in Try-On)
  // must NEVER affect the live in-game avatar's skin materials or the shared template
  const tryOnComposedTex = new THREE.Texture();
  tryOnComposedTex.name = 'TryOnWarmHazelComposite';
  for (const mat of tryOnMats) {
    mat.map = tryOnComposedTex;
  }

  assert.equal(inGameMats[0].map, baseSkinTex);
  assert.equal(inGameMats[1].map, baseSkinTex);
  assert.equal(sharedHeadMat.map, baseSkinTex);
  assert.equal(tryOnMats[0].map, tryOnComposedTex);
});

test('one-piece dresses, rompers, and sets hide when trying separate bottoms or tops and expose base bra / underwear appropriately', () => {
  const mkItem = (
    overrides: Partial<WardrobeCatalogItem> & Pick<WardrobeCatalogItem, 'id' | 'name' | 'slot'>,
  ): WardrobeCatalogItem => ({
    gender: 'female',
    subtitle: 'Test garment',
    collection: 'Cerria Boutique',
    priceCerbuck: 30,
    isStarterDefault: false,
    glbPath: `/assets/outfit/fitted/female/${overrides.id}.glb`,
    swatchGradient: ['#111111', '#333333'],
    accentHex: '#ffffff',
    ...overrides,
  });

  const knownDress = mkItem({
    id: 'fit_f_top_ef01ea83',
    name: 'Nycsept 263',
    slot: 'top',
  });
  const namedRomper = mkItem({
    id: 'custom_romper_test',
    name: 'Lace Romper',
    slot: 'top',
  });
  const runtimeRegisteredDress = mkItem({
    id: 'custom_runtime_onepiece',
    name: 'Autumn 99',
    slot: 'top',
    glbPath: '/assets/outfit/fitted/female/runtime_onepiece_test.glb',
  });
  const separateTop = mkItem({
    id: 'new_player_f_top_halter',
    name: 'Halter Top',
    slot: 'top',
  });
  const separateSkirt = mkItem({
    id: 'fit_f_bottoms_business_1',
    name: 'Business 1',
    slot: 'bottoms',
  });
  const chestCoveringOverall = mkItem({
    id: 'fit_m_bottoms_e3fc43da',
    name: 'Heroiap 1',
    slot: 'bottoms',
    gender: 'male',
  });
  const fullSet = mkItem({
    id: 'set_evening_gown',
    name: 'Evening Gown Set',
    slot: 'set',
  });

  assert.equal(isOnePieceGarmentItem(knownDress), true);
  assert.equal(isOnePieceGarmentItem(namedRomper), true);
  assert.equal(isOnePieceGarmentItem(chestCoveringOverall), true);
  assert.equal(isOnePieceGarmentItem(fullSet), true);
  assert.equal(isOnePieceGarmentItem(separateTop), false);
  assert.equal(isOnePieceGarmentItem(separateSkirt), false);

  assert.equal(isOnePieceGarmentItem(runtimeRegisteredDress), false);
  registerOnePieceGarmentGlbPath('/assets/outfit/fitted/female/runtime_onepiece_test.glb#torso');
  assert.equal(isOnePieceGarmentItem(runtimeRegisteredDress), true);

  // 1. Wearing a one-piece dress (even if hideBaseBra was true) -> selecting Bottoms hides the dress and restores base bra
  let draft: WardrobeOutfitDraft = {
    ...EMPTY_WARDROBE_DRAFT,
    topId: knownDress.id,
    hideBaseBra: true,
  };
  draft = applyItemSelectionToDraft(draft, separateSkirt);
  assert.equal(draft.topId, null, 'one-piece dress must clear when trying bottoms');
  assert.equal(draft.bottomsId, separateSkirt.id);
  assert.equal(draft.hideBaseBra, false, 'base bra must be visible when only bottoms are worn');

  // 2. Wearing a full costume set -> selecting Bottoms clears the set and exposes base bra
  let fromSetToBottoms = applyItemSelectionToDraft(
    { ...EMPTY_WARDROBE_DRAFT, setId: fullSet.id, hideBaseBra: true },
    separateSkirt,
  );
  assert.equal(fromSetToBottoms.setId, null);
  assert.equal(fromSetToBottoms.topId, null);
  assert.equal(fromSetToBottoms.bottomsId, separateSkirt.id);
  assert.equal(fromSetToBottoms.hideBaseBra, false);

  // 3. Wearing a full costume set -> selecting Top clears the set and exposes base underwear (celana dalam)
  let fromSetToTop = applyItemSelectionToDraft(
    { ...EMPTY_WARDROBE_DRAFT, setId: fullSet.id, hideBaseUnderwear: true },
    separateTop,
  );
  assert.equal(fromSetToTop.setId, null);
  assert.equal(fromSetToTop.topId, separateTop.id);
  assert.equal(fromSetToTop.bottomsId, null);
  assert.equal(fromSetToTop.hideBaseUnderwear, false);

  // 4. Wearing a chest-covering one-piece bottoms/overall -> selecting Top hides the overall and exposes base underwear
  let fromOverallToTop = applyItemSelectionToDraft(
    { ...EMPTY_WARDROBE_DRAFT, bottomsId: chestCoveringOverall.id, hideBaseUnderwear: true },
    separateTop,
  );
  assert.equal(fromOverallToTop.topId, separateTop.id);
  assert.equal(fromOverallToTop.bottomsId, null);
  assert.equal(fromOverallToTop.hideBaseUnderwear, false);

  // 5. Wearing separate bottoms -> selecting a one-piece dress clears the separate bottoms
  let fromSkirtToDress = applyItemSelectionToDraft(
    { ...EMPTY_WARDROBE_DRAFT, bottomsId: separateSkirt.id },
    knownDress,
  );
  assert.equal(fromSkirtToDress.topId, knownDress.id);
  assert.equal(fromSkirtToDress.bottomsId, null);

  // 6. Wearing a regular separate top + regular separate bottoms keeps both slots equipped
  let regularCombo = applyItemSelectionToDraft(EMPTY_WARDROBE_DRAFT, separateTop);
  regularCombo = applyItemSelectionToDraft(regularCombo, separateSkirt);
  assert.equal(regularCombo.topId, separateTop.id);
  assert.equal(regularCombo.bottomsId, separateSkirt.id);
});

test('isOnePieceConnectedGarmentMeshes accurately detects one-piece dresses/playsuits vs separate tops and bottoms by bind-pose vertical span', () => {
  const mkBandMesh = (name: string, minY: number, maxY: number): THREE.Mesh => {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, minY, 0, 0.2, maxY, 0, -0.2, (minY + maxY) * 0.5, 0], 3),
    );
    const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial());
    mesh.name = name;
    return mesh;
  };

  // Female default starter playsuit on cerria-female-03.glb (y=[0.707, 1.330], no separate default legs)
  const femaleStarterPlaysuit = mkBandMesh('Blitz_Outfit03_Top_Mesh', 0.707, 1.33);
  const span = measureGarmentMeshesVerticalSpan([
    femaleStarterPlaysuit,
    mkBandMesh('Blitz_Outfit03_Top_Outline', 0.1, 1.5),
  ]);
  assert.ok(span);
  assert.ok(Math.abs(span.minY - 0.707) < 1e-4);
  assert.ok(Math.abs(span.maxY - 1.33) < 1e-4);
  assert.equal(isOnePieceConnectedGarmentMeshes([femaleStarterPlaysuit], 'torso', false, false), true);

  // Regular separate female top (y=[0.810, 1.341])
  const femaleSeparateTop = mkBandMesh('Female_Crop_Top', 0.81, 1.341);
  assert.equal(isOnePieceConnectedGarmentMeshes([femaleSeparateTop], 'torso', false, false), false);

  // Male default starter hoodie (y=[0.831, 1.398]) with separate default shorts
  const maleStarterHoodie = mkBandMesh('Blitz_Male_NewPlayer_Top', 0.831, 1.398);
  assert.equal(isOnePieceConnectedGarmentMeshes([maleStarterHoodie], 'torso', true, true), false);

  // Male full-body suit / jumpsuit (y=[0.0, 1.35])
  const maleFullSuit = mkBandMesh('Male_Full_Suit', 0.0, 1.35);
  assert.equal(isOnePieceConnectedGarmentMeshes([maleFullSuit], 'torso', true, true), true);

  // Regular skirt / shorts (y=[0.547, 0.947]) vs chest-covering overall bottoms (y=[0.547, 1.292])
  const regularSkirt = mkBandMesh('Business_1_Skirt', 0.547, 0.947);
  const chestOverall = mkBandMesh('Heroiap_1_Overall', 0.547, 1.292);
  assert.equal(isOnePieceConnectedGarmentMeshes([regularSkirt], 'legs', false, false), false);
  assert.equal(isOnePieceConnectedGarmentMeshes([chestOverall], 'legs', true, true), true);
});

test('Every Wardrobe Animation Set resolves native sit and bed-lay clip candidates and updates cleanly on switch', () => {
  const animSets = WARDROBE_STUDIO_ITEMS.filter((i) => i.slot === 'style_anim');
  assert.ok(animSets.length >= 8, 'Expected all built-in Animation Sets');
  for (const item of animSets) {
    const resolved = resolveWardrobeDraftAnimStyle({
      ...EMPTY_WARDROBE_DRAFT,
      animSetId: item.id,
    });
    assert.ok(
      resolved.sitClipCandidates.length > 0,
      `Animation Set ${item.id} must resolve at least one sitClipCandidate`,
    );
    assert.ok(
      resolved.layClipCandidates.length > 0,
      `Animation Set ${item.id} must resolve at least one layClipCandidate`,
    );
  }
  const runway = resolveWardrobeDraftAnimStyle({ ...EMPTY_WARDROBE_DRAFT, animSetId: 'style_anim_runway' });
  const formal = resolveWardrobeDraftAnimStyle({ ...EMPTY_WARDROBE_DRAFT, animSetId: 'style_anim_formal' });
  const street = resolveWardrobeDraftAnimStyle({ ...EMPTY_WARDROBE_DRAFT, animSetId: 'style_anim_street' });
  assert.equal(runway.sitClipCandidates[0], 'nadia_sit.001');
  assert.equal(runway.layClipCandidates[0], 'nadia_lay.001');
  assert.equal(formal.sitClipCandidates[0], 'raka_sit.001');
  assert.equal(formal.layClipCandidates[0], 'raka_lay.001');
  assert.equal(street.sitClipCandidates[0], 'bima_sit.001');
  assert.equal(street.layClipCandidates[0], 'bima_lay.001');

  assert.equal(resolveStyleTagLayClipCandidates('Runway Glam', 'female')[0], 'nadia_lay.001');
  assert.equal(resolveStyleTagLayClipCandidates('Street HipHop', 'male')[0], 'bima_lay.001');
  assert.equal(resolveStyleTagLayClipCandidates('Energetic Idol', 'female')[0], 'tari_lay.001');
});


