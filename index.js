// This is the start of index.js
    import { getContext } from '../../../extensions.js';
import {
    WORLD_SCHEMA_VERSION,
    WORLD_FLAVOR_COOLDOWN,
    REGION_PROGRESSION,
    WORLD_GEOGRAPHY,
    WORLD_FLAVORS,
    WORLD_ZONE_OVERRIDES,
    ONWARD_DIRECTIONS,
    REGION_LAYOUTS,
    REGION_TERRAINS,
    REGION_GEOGRAPHY_PROFILES,
    KEYSTONE_TRINKETS,
    AETHERMOOR_ACHIEVEMENTS,
    QUEST_ARCHETYPES,
    QUEST_ARCHETYPES_BY_CHANNEL,
    QUEST_PROBLEM_LENSES,
    INSTANCE_ARCHETYPES,
    DUNGEON_CLUE_TEMPLATES,
    CHRONICLE_CONFIG
} from './data.js';

import {
    worldHash,
    worldSelectionHash,
    worldChoice,
    createWorldSeed,
    zoneDisplayName,
    ZONE_DIFFICULTIES,
    regionalProgressionSnapshot,
    zoneBaseLevel,
    zoneEquipmentLevel,
    zoneEconomicLevel,
    zoneEconomicTier,
    zoneContractSilverUnit,
    zoneMobLevels,
    zoneEliteLevels,
    zoneBossLevel,
    zoneTierFromBaseLevel,
    ZONES,
    TANSY_SLOTS,
    QTIK_SLOTS,
    assert,
    int,
    clone,
    enemyTier,
    nextXp,
    mobStats,
    gearBonus,
    normalizeMatrixInventory,
    normalizeEquipmentIdentities,
    isCrewEquipment,
    establishEquipmentIdentity,
    equipmentCommissionProvenance,
    recordEquipmentRefit,
    matrixStackKey,
    matrixQuantity,
    matrixDisplayName,
    consumeAetherMatrix,
    equipmentResaleValue,
    matrixResaleQuote,
    blacksmithLaborQuote,
    blacksmithMaterialOptions,
    blacksmithEquipmentQuote,
    availableEquipmentFinishes,
    equippedTrinket,
    trinketBudget,
    magpieSalvageProfile,
    rollTreasureFromState,
    createAetherMatrix,
    addAetherMatrix,
    SHADOW_UNLOCK_LEVEL,
    QTIK_AWAKENING_LEVEL,
    qtikMaxStunCharges,
    qtikMaxIcePatchCharges,
    SHADOW_TYPE_LABELS,
    shadowTierFromLevel,
    detectPostCombatShadowImprints,
    shadowMechanics,
    achievementBonuses,
    achievementPrivileges,
    achievementUnlockRewards,
    achievementXpQuote,
    amountWithPercentageBonus,
    startingReputationSteps,
    tradeListingCapacity,
    concurrentRumorCapacity,
    landmarkProgress,
    derived,
    live,
    roll,
    xpForKill,
    silverForKill,
    applyXp,
    consumableDefinition,
    herbalistStock,
    normalizeConsumableInventory,
    normalizeSupplyId,
    sanitizeSupplyText,
    deriveSupplyId,
    supplyEntries,
    normalizeSuppliesInventory,
    cosmeticStockName,
    gearCosmeticStockKey,
    potionCosmeticStockKey,
    LOOT_RARITY_INFO,
    ZONE_LOOT_MATERIALS,
    lootBonus,
    combatFoeLabel,
    sanitizeChronicleText,
    sanitizeCastLook,
    normalizeChronicleId,
    normalizeChronicleTags,
    normalizeChroniclesState,
    physicalOriginZone,
    physicalRegionZones,
    allPhysicalRegions,
    deriveCrewFamiliarity,
    findRelevantChronicleRecall
} from './core.js';

import {
    escapeSystemLogHtml,
    GEAR_SLOT_LABELS,
    gearSlotLabel,
    formatGearLabel,
    acquiredItemsCardHtml,
    achievementUnlockedCardHtml,
    shadowBindNarrationPacket,
    TRADE_MARKET_LABELS,
    tradeSettleNarrationPacket,
    tradeListingNarrationPacket,
    chestLootNarrationLines,
    instanceChestNarrationPacket,
    instanceNarrationPacket,
    travelNarrationPacket,
    discoveryNarrationPacket,
    msqOfferNarrationPacket,
    questOfferNarrationPacket,
    inventoryActionNarrationPacket,
    innRestNarrationPacket,
    questDiscoveryContextPacket,
    questDiscoveryReminderPacket,
    questTerminalNarrationPacket,
    questDiscoveryNarrationPacket,
    questDeliveryNarrationPacket,
    questActionNarrationPacket,
    avoidEncounterNarrationPacket,
    narrativeFoeLabels,
    combatNarrationPacket,
    combatRecapParts,
    combatRecapPrompt,
    onwardRoadsContextPacket,
    settlementWorkContextPacket,
    gmProposalContextPacket,
    extendStayNarrationPacket,
    zoneSpineBlueprint,
    zoneSpineRequestPacket,
    regionalIdentityRequestPacket,
    regionalIdentityContextPacket,
    enRouteContextPacket,
    stockNamingRequestPacket,
    regionNodeDisplayLabel,
    equippedKitLine,
    crewLocationStatusLine,
    currentEncounterContextPacket,
    settlementShopBriefingPacket,
    blacksmithTransactionNarrationPacket,
    herbalistTransactionNarrationPacket,
    curioSaleHandoffParts,
    civilianExpensePacket,
    npcIntroductionPacket,
    instanceIdentityPacket,
    instanceThemeRequestPacket,
    questCargoDeliveryPacket,
    dungeonCluePacket,
    dungeonDiscoveryPacket,
    subplotContextPacket,
    zoneSpineAmbientPacket,
    settlementSocialContextPacket,
    questJournalContextPacket
} from './narration.js';

import { createAethermoorUi } from './ui.js';


/*
 * ARCHITECTURE / CAMPAIGN CONTEXT
 *
 * Preserve the reasoning behind cross-system changes in comments.
 * Document invariants, migration assumptions, and unfinished integration;
 * do not merely describe what an individual line does.
 *
 * World invariants:
 * - Zone numbers control progression formulas, not settlement identity.
 * - Geography flows between neighboring regions via a 3-road forward
 *   Crossroads (1 Post-Calamity Frontier + 2 Pre-Calamity Flavors).
 * - Proper region and settlement names are generated by the GM on arrival
 *   alongside STOCK_NAMES; stable IDs identify places and factions.
 * - Generated world records are saved and must not be regenerated later.
 * - World generation must not advance combat/loot RNG.
 *
 * Provider output quirk:
 * - Never use title-case "F" + "inal" in identifiers, strings, or comments.
 *   The LLM provider strips that exact token from replies, corrupting pasted
 *   patches. Lowercase (`final`, `finale`) and all-caps (`FINAL`, `FINALE`)
 *   are safe; prefer `isClimax` / `Last` / `Climax`.
 *
 * DESIGN PHILOSOPHY & BALANCE INVARIANTS (do not drift across future passes):
 * 1. RP-first story with a coat of MUX paint: progression, loot, and combat
 *    are fuel to move across regions, meet locals, and discover vistas — not
 *    an MMO grind spreadsheet.
 * 2. Two fight types only:
 *    - Trash packs are Skirmisher delivery vehicles whose job is whittling
 *      Tansy's persistent Shadow-Veil (the only resource that persists
 *      between fights). Do not tune the whole game around trash-mob parity.
 *    - Elites & Bosses are the real tactical tests.
 * 3. Role purity: Q'tik is the Anvil & Control (never the main or AoE DPS). Tansy is the
 *    Hammer & Commander (single-target & AoE damage). Each character's gear
 *    affects only their own powers.
 * 4. Protected kryptonites:
 *    - Q'tik's weakness is stacking debuffs (never let stances or trinkets
 *      cleanse or ignore debuffs; her regen/DEF handle straight damage).
 *    - Tansy's weakness is persistent Veil attrition (no out-of-combat Veil
 *      regen and no healing trinkets that replace potions, Inns, or Lv 10
 *      Shadow-Mender).
 * 5. Deterministic buttons over feast-or-famine RNG: pressing an active skill
 *    or equipping a Keystone Trinket must produce a reliable tactical result rather than praying for a d6 roll.
 * 6. REGIONAL PROGRESSION:
 * - Difficulty is a player-selected punch-up opportunity, not
 *   continuous enemy scaling or an equipment-quality multiplier.
 * - The region permanently snapshots its progression references
 *   upon actual first arrival, never during road selection,
 *   destination naming or advance world preparation.
 * - baseLevel controls enemy progression.
 * - equipmentLevel controls Blacksmith stock and newly acquired
 *   equipment or crafting material power.
 * - economicLevel controls regional contract and treasure values.
 * - Combat silver remains tied to individual enemy levels.
 * - Civilian commerce remains independent of these references.
 * - Thornhaven retains introductory Level 1 progression.
 * - Previously visited regions preserve their original progression.
 * - Crew level increases never rewrite established regional values.
 * - New Elite and Boss minimum-level rules remain separate from
 *   regional snapshots. Persistent encounters retain locked rosters.
 * - Consult REGION_PROGRESSION and regionalProgressionSnapshot()
 *   rather than duplicating difficulty or progression arithmetic.
 * 7. Ideal progression pacing: Zone 1 = Stun/Vitals basics (3-mob packs);
 *    Zone 2 = 4–5 mob packs (Bodyguard, Visor, Ice Patch + Overrun);
 *    Lv 10 (~Zone 3) = Q'tik First Awakening & Tansy's Shadow Deck.
 * 8. Overland vs. Instance split:
 *    - Overland = exploration, lore, scenic landmarks, NPCs, rumors, and RP beats.
 *    - Instances = action, delving, combat, and treasure (never empty lore/scenic
 *      alcoves; dead ends always hold threats or chests; quiet rooms exist only
 *      as multi-exit navigation junctions).
 * 9. Intentional combat and progression decisions:
 *    - Stun interrupts the first exchange response, but disables
 *      that Brute's Guard and Cover for the ENTIRE turn. This is
 *      deliberate counterplay against protected Skirmishers after
 *      Ice Patch has been spent. The DEF reduction also lasts all turn.
 *    - Bodyguard currently forfeits Q'tik's personal attack. She may
 *      still retaliate through Thorns Ward. A future replacement of Bodyguard for Taunt redesign
 *      mat yet be considered to drop the personal attack forfeitting.
 *    - Crew ATK is intentionally combined and enemy DEF is applied
 *      once per direct strike. Ice Melee currently scales from shared
 *      ATK while Tansy stands. Revisit only during a damage design pass.
 *    - A failed escape permits enemy retaliation, including a lethal
 *      Thorns Ward counterattack. Such a victory earns normal rewards.
 *    - New Elites never spawn below crew level. New regional Bosses
 *      remain at least one level above the crew. Neither floor applies
 *      retroactively to an already discovered encounter blueprint:
 *      leaving to improve gear or level before retrying is intentional.
 * - Wearable equipment and Keystones are manufactured only at the
 *   Blacksmith. Adventuring supplies Aether Matrices, merchandise
 *   and curios through the unified category-first treasure tables.
 *   Encounters spawned before the treasure conversion keep their
 *   locked wearable rewards until resolved. Independent Keystone
 *   drops are retired.
 * - Skill Tomes remain premium Aether-Net merchandise because
 *   learned skills persist independently of equipment progression.
 * - Regional progression is forward-only by design. Historical
 *   world records preserve continuity, not a promise of return travel.
 *
 * 10. INTENTIONAL ENCOUNTER PROGRESSION AND ROLE DESIGN:
 *    - Ordinary trash mobs are NOT intended to threaten Q'tik
 *      consistently. Her ability to shrug off ordinary physical
 *      pressure is intentional. Do not repeatedly flag this as a
 *      balance defect or reduce her DEF/regen to force trash parity.
 *    - Trash primarily pressures Tansy's persistent Shadow-Veil.
 *      Elite/Boss afflictions and tactical combinations threaten Q'tik.
 *    - Future encounter progression under consideration:
 *      3 ordinary mobs -> 4+ ordinary mobs -> solo Elites ->
 *      Elite + specialists -> dual Elites + specialists.
 *      This is a FUTURE design direction, NOT implemented or balanced.
 *      Increasing encounter complexity is the intended long-term
 *      answer to crew resilience, not endlessly inflated trash stats.
 *    - Visor is utility: bypass Brute Guard and disrupt eligible
 *      responses. It must not become a chainable damage multiplier.
 * - Shadow-Hexer provides DEF reduction, not direct ATK.
 *   Skirmishers are safe DPS; loose weasels are maximum DPS.
 * - Randomized Keystone ability reforging remains retired.
 *   Blacksmith refitting preserves an existing ability.
 *   A different ability requires a separate commission.
 * - Tansy's Keystones express a survival vs. spoils choice: Umbral Ward
 *   preserves the Shadow-Veil (linear stat + FIN absorb); Magpie's Fang
 *   accumulates a hidden post-victory salvage gauge (1× Pack, 2× Elite,
 *   3× Boss; Tansy standing at victory) that rolls regional Uncommon or
 *   Rare Aether Matrices at 100%, rewarding FIN specialization past the
 *   regional baseline and feeding the Blacksmith silver sink.
 *
 * EQUIPMENT, MATERIALS AND BLACKSMITH DESIGN:
 *
 * - Adventuring supplies exceptional materials. Civilization
 *   supplies expertise. Silver pays for the Blacksmith's labor.
 * - Pre-Calamity mimetic aetherwork adapts equipment to the
 *   wearer's physiology and aetheric signature. Keystone powers
 *   express the wearer's own nature through that material.
 * - Aether Matrices are universal. They are never restricted
 *   to an owner, slot, finish or individual Keystone ability.
 * - Common material is supplied locally by the Blacksmith.
 *   Uncommon and better materials are physical inventory stacks.
 *   Legendary progression remains disabled until explicitly
 *   introduced by a future design pass.
 * - Matrix raw power is established from the originating region's
 *   equipment reference once, at acquisition. A later journey,
 *   level increase or difficulty choice cannot change its power.
 * - Equivalent rarity and raw stat define one Matrix stack.
 *   Matrices never enter equipment bags or Aether-Net listings.
 * - Permanent equipment identity belongs to the owned item,
 *   not its rarity, stat, slot, display name or current owner
 *   container. Equipping and displacement preserve identity.
 * - Equipment IDs use a campaign-local sequence independent of
 *   combat, treasure, world generation and social RNG.
 * - Historical equipment preserves its existing statistics and
 *   appearance. Unknown commissioning provenance remains unknown.
 * - Genuine commissions establish original region and settlement
 *   provenance. Refits preserve identity, provenance, appearance,
 *   owner, current location and Keystone ability while replacing
 *   mechanical power and equipment finish.
 * - Refit history tracks total refits and distinct refit regions.
 *   The previous Matrix is destroyed, never returned to inventory.
 * - BLACKSMITH_RULES owns equipment reclamation and minimum refit
 *   labor. AETHER_MATRIX_CATALOG owns material and commission rates.
 * - Equipment and Matrix resale are distinct reclamation systems.
 *   Matrix resale privileges apply once to aggregate sale value.
 * - blacksmithLaborQuote() combines finish pricing and applicable
 *   discounts before rounding. Reclamation credit applies afterward
 *   and can never produce a separate silver payment.
 * - Refitting costs the equivalent commission less equipment
 *   reclamation credit, subject to minimum labor. Unused credit
 *   is forfeited. Refitting never recovers a physical Matrix.
 * - blacksmithEquipmentQuote() resolves manufacturing results.
 *   planBlacksmithExchange() owns authoritative exchange planning,
 *   material reservations, sales, ownership changes and pricing.
 * - resolveVendorSelection() returns detached quotations without
 *   a state property. resolveVendorTradeCommit() reconstructs the
 *   transaction against current inventory and settlement authority.
 * - Never trust UI-provided prices, discount rates, allocations,
 *   equipment objects, provenance or material availability.
 * - Equipment refits identify owned items by permanent equipmentId,
 *   not mutable bag positions. Sale and refit of the same item are
 *   mutually exclusive. Shared Matrix demand cannot exceed stock.
 * - Commissioned equipment is bound. Direct equipping returns
 *   displaced equipment to the bag without automatically selling it.
 * - synchronizeEquipmentStats() adjusts current health proportionally
 *   once per complete equipment exchange, avoiding intermediate
 *   rounding. Crafting never heals a fallen protagonist.
 * - The historical Common stock catalog and legacy purchasing adapter
 *   are retired. Regional stock naming derives commission names from
 *   the shared slot list, and settlement narration describes
 *   Blacksmith services rather than a fixed catalog.
 * - rollTreasureFromState() owns all randomized treasure grants and
 *   applies them to saved state immediately. Sealed Cache contracts
 *   pay a locked Uncommon Matrix; legacy wearable salvage offers
 *   remain payable. Matrix chance privileges redistribute existing
 *   table weight and never add extra rolls.
 * - Fictional civilian possessions are independent of combat gear
 *   and do not occupy equipment slots or grant combat attributes.
 *
 * ACHIEVEMENT AND SYSTEM PRIVILEGE ARCHITECTURE:
 *
 * - Levels establish natural power. Equipment establishes acquired
 *   power. Achievements establish exceptional qualities and permanent
 *   System privileges earned through the crew's adventures.
 * - Earned achievement IDs on crew.achievements remain the sole
 *   persistent source of permanent achievement benefits.
 * - achievementBonuses() owns flat combat attributes only. Keep
 *   merchant, treasure and progression privileges out of derived().
 * - achievementPrivileges() aggregates capped permanent benefits.
 *   Never scatter individual achievement ID checks through ordinary
 *   gameplay calculations or duplicate totals in saved state.
 * - ACHIEVEMENT_PRIVILEGES defines numeric reward vocabulary, units
 *   and caps. SYSTEM_PRIVILEGE_RULES defines combined limits and
 *   default capacities.
 * - Percentage benefits stack additively, not multiplicatively.
 *   Apply them to aggregate reward amounts before rounding.
 * - Percentage-point treasure improvements redistribute an existing
 *   reward table. They are not independent extra treasure rolls.
 * - Combat XP privileges apply to the complete encounter XP after
 *   level-gap adjustments. Contract and landmark XP remain distinct
 *   reward sources, even when triggered by a combat victory.
 * - Permanent XP privileges never modify level thresholds or death
 *   penalties.
 * - Equipment finishes select existing gearAllocation() outcomes.
 *   Standard is always available. Alternative finishes require
 *   earned privileges, apply to all 13 crew slots (including
 *   Keystones), and must produce a distinct result.
 * - availableEquipmentFinishes() and resolveEquipmentFinish() own
 *   finish eligibility and rounding-related duplicate suppression.
 * - Blacksmith reputation and achievement discounts share a combined
 *   ceiling. Reclamation credit remains separate from discounts.
 * - tradeListingCapacity() and concurrentRumorCapacity() own their
 *   respective engine limits. Achievement requirements remain
 *   independent of the crew's current capacity.
 * - Starting reputation privileges belong to actual first regional
 *   arrival, never settlement creation, road selection or migration.
 * - achievementUnlockRewards() plans one-time payments exclusively
 *   from genuinely new unlocks. Payment must occur atomically with
 *   the achievement unlock, never on reload, migration, receipt
 *   rendering or message replay.
 * - Preserve existing earned IDs when requirements change. When
 *   revising historical flat HP rewards, migrate current HP
 *   proportionally using the previous and revised maximums.
 * - Do not introduce permanent achievement benefits that replace
 *   Veil attrition, debuff counterplay, summon constraints or
 *   limited-use tactical abilities.
 * - The revised reward catalog (Revision 1) is active. Flat combat
 *   rewards are deliberately modest for early achievements; permanent
 *   privileges and one-time starter payments carry the rest. One-time
 *   silver and consumables pay atomically with each genuinely new
 *   unlock and never retroactively for pre-revision earns.
 * - ACHIEVEMENT_REWARD_VERSION stamps each crew. Bump it whenever a
 *   catalog revision changes derived maximum HP; the migration scales
 *   saved current HP proportionally using the saved maxHp readouts.
 * - Privileges consumed by the engine: Blacksmith discount and
 *   finishes, Matrix resale, chest/cache Matrix points, Aether-Net
 *   listing and rumor capacity, combat/contract/landmark XP
 *   percentages, curio resale, Bidding War proceeds and first-arrival
 *   starting reputation.
 *
 * 11. FICTIONAL AND MECHANICAL AUTHORITY:
 *    - Aethermoor is a shared, inhabited VRMMO. The scenario owns
 *      population, culture and the ordinary use of geographical space.
 *    - Mechanical events describe the crew's adventure, not the
 *      totality of activity taking place around them.
 *    - Quiet travel means no additional mechanical discovery. It does
 *      not imply solitude, silence or a required narrative length.
 *    - Vignettes direct narrative attention. Social seeds establish
 *      initial characterization. Neither authorizes population itself.
 *    - Other people's activities, equipment and adventures belong to
 *      the GM unless they affect the crew's mechanical state.
 *    - Keep prohibitions scoped to the event they protect. Avoid
 *      recurring absence-of-content steps and example-driven lists
 *      of ambient activities. Broad examples become repeated scenes.
 *    - Asking for work must not spontaneously produce assignments.
 *      Preserve the distinction between independently chosen activity
 *      and unsolicited GM-generated adventure hooks.
 *
  * 12. SAVE COMPATIBILITY POLICY:
 *    - Balancing and overhaul passes assume a fresh campaign. Saves
 *      created before this overhaul are unsupported; no migration
 *      shims are maintained for them.
 *    - Retired accordingly: pre-overhaul wearable drops and their
 *      payout paths, legacy trinket mapping, trail signs, regional /
 *      achievement / equipment-identity migrations, and historical
 *      repair blocks in ensureWorldRecords().
 *    - Keep cheap structural defaults (||= guards) that protect
 *      current saves against partial loads.
 *    - Reintroducing a migration requires a deliberate version bump
 *      and its own pass; do not grow ad-hoc legacy branches.
 *
 * PLAYTEST BACKLOG - NOT RELEASE BLOCKERS.
 * These are known follow-up items, not instructions to interrupt
 * playtesting or reopen a full audit on every unrelated patch.
 * Confirm actual gameplay impact before expanding their scope.
 *
 * Combat / progression:
 * - Victory recap can repeat turns already narrated individually.
 *   Track consumed combat turns separately from the complete UI ledger.
 * - Consider locking Boss reinforcement reserves across retries.
 * - Decide whether a sacrificed Warder can be resummoned with its
 *   lethal save exhausted. Current behavior permits resummoning.
 * - Potion grades still scale with zone number, not regional base level.
 *   Preserve existing bottle potency if migrating to economic tiers.
 * - +10 punch-up achievement and XP bracket are generally beyond the
 *   current difficulty options. Revisit during encounter progression.
 * - Forecast assumes connecting attacks and unchanged defenses.
 * - Combat ledger lacks some individual enemy damage attribution.
 *
 * World / quests:
 * - Protect remaining seeded landmarks, signs and social encounters
 *   from quest placement on crowded maps. Consolidate reservation rules.
 * - Add UI access for abstract off-map quest and rumor destinations.
 * - Consider map markers for narrated but delayed sidequest offers.
 * - Preserve distinct UI labels for repeated terrain names.
 * - Review whether cancelling an unvisited site should retain its delve.
 * - GM proposals need fiction-compatible objectives and location scope.
 * - Field-job objectives should not use generic item-recovery wording.
 * - Consider retaining a compact problem-lens reminder after briefing.
 * - Local Fixer is less accessible after settlement contract removal.
 *
 * Narration / persistence:
 * - Add compact merchant and curio transaction handoffs.
 * - Review retained-swipe reconciliation for cosmetic names, quest
 *   labels, instance themes, regional spines and opponent identities.
 * - Review civilian expense clamping and pending purchase conflicts.
 * - Verify generation event ordering against real SillyTavern logs.
 * - Move procedural branching delve layout rolls off combat RNG.
 * - Consider regional history compaction for long campaigns; migrate
 *   lifetime achievement counters before removing historical records.
 * - Reduce unnecessary full-state cloning in notification scheduling.
 * - Remove retired Paper Doll, combat log, progression and unreachable
 *   immediate background-event code during a dedicated cleanup pass.
 */

 
function nextCandidateProfiles(zoneRecord) {
    const profile = zoneRecord?.geography?.profile || 'valley';
    const geo = WORLD_GEOGRAPHY[profile] || WORLD_GEOGRAPHY.valley;
    const cameFrom = zoneRecord?.geography?.transitionFrom || null;
    const filtered = geo.next.filter(entry => entry !== cameFrom);

    return filtered.length > 0 ? filtered : [...geo.next];
}

function pickFlavoredCardsForTerrain(world, nextZoneNumber, profile, excludeIds, count, slotKey = 0) {
    const history = world.flavorHistory || {};
    const eligible = Object.values(WORLD_FLAVORS).filter(card =>
        card.id !== 'frontier' &&
        !excludeIds.has(card.id) &&
        card.terrains.includes(profile)
    );

    const offCooldown = eligible.filter(card => {
        const record = history[card.id];
        return !record || (nextZoneNumber - record.lastZone) >= WORLD_FLAVOR_COOLDOWN;
    });

    const pool = offCooldown.length >= count
        ? offCooldown
        : [...eligible].sort((a, b) =>
            (history[a.id]?.lastZone || 0) - (history[b.id]?.lastZone || 0)
        );

    const picked = [];
    const remaining = [...pool];

    for (let index = 0; index < count && remaining.length > 0; index++) {
        const chosen = worldChoice(
            world,
            `flavor:${nextZoneNumber}:${profile}:${slotKey}:${index}`,
            remaining
        );
        picked.push(chosen);
        remaining.splice(remaining.indexOf(chosen), 1);
    }

    return picked;
}

function buildOnwardOptions(world, fromZoneNumber) {
    const fromZone = world.zones?.[fromZoneNumber];
    if (!fromZone) return [];

    const nextZoneNumber = fromZoneNumber + 1;
    const candidates = nextCandidateProfiles(fromZone);
    const dirShift = worldHash(`${world.seed}:dirs:${fromZoneNumber}`) % 3;
    const dirs = [
        ONWARD_DIRECTIONS[dirShift % ONWARD_DIRECTIONS.length],
        ONWARD_DIRECTIONS[(dirShift + 1) % ONWARD_DIRECTIONS.length],
        ONWARD_DIRECTIONS[(dirShift + 2) % ONWARD_DIRECTIONS.length]
    ];

    const shuffledProfiles = [...candidates];
    for (let i = shuffledProfiles.length - 1; i > 0; i--) {
        const j = worldHash(`${world.seed}:terrain-shuffle:${fromZoneNumber}:${i}`) % (i + 1);
        [shuffledProfiles[i], shuffledProfiles[j]] = [shuffledProfiles[j], shuffledProfiles[i]];
    }

    const frontierProfile = shuffledProfiles[0];
    const usedFlavors = new Set(['frontier']);
    if (fromZone.flavor?.id) {
        usedFlavors.add(fromZone.flavor.id);
    }
    const options = [{
        id: `onward-z${fromZoneNumber}-1`,
        direction: dirs[0],
        profile: frontierProfile,
        geographyLabel: WORLD_GEOGRAPHY[frontierProfile].label,
        flavorId: 'frontier',
        flavorLabel: WORLD_FLAVORS.frontier.label,
        flavorHook: WORLD_FLAVORS.frontier.hook,
        rumor: WORLD_FLAVORS.frontier.rumor,
        transitBridge: null,
        customPitch: null,
        regionName: null,
        settlementName: null
    }];

    for (let slot = 1; slot <= 2; slot++) {
        const profile = shuffledProfiles[slot % shuffledProfiles.length];
        const [card] = pickFlavoredCardsForTerrain(
            world,
            nextZoneNumber,
            profile,
            usedFlavors,
            1,
            slot
        );

        const chosen = card || WORLD_FLAVORS.frontier;
        usedFlavors.add(chosen.id);

        options.push({
            id: `onward-z${fromZoneNumber}-${slot + 1}`,
            direction: dirs[slot],
            profile,
            geographyLabel: WORLD_GEOGRAPHY[profile].label,
            flavorId: chosen.id,
            flavorLabel: chosen.label,
            flavorHook: chosen.hook,
            rumor: chosen.rumor,
            transitBridge: chosen.transitBridge || null,
            customPitch: null,
            regionName: null,
            settlementName: null
        });
    }

    return options;
}

function applyOnwardOptionToNextZone(state, fromZoneNumber, option) {
    const world = state.world;
    const nextNumber = fromZoneNumber + 1;
    const previous = world.zones[fromZoneNumber];
    const geo = WORLD_GEOGRAPHY[option.profile];
    assert(geo, `Unknown geography profile: ${option.profile}`);

    const flavor = WORLD_FLAVORS[option.flavorId] || WORLD_FLAVORS.frontier;
    const history = world.flavorHistory?.[flavor.id];
    const settlementId = `settlement-z${nextNumber}-primary`;
    const locationId = `outpost-z${nextNumber}`;
    const existingZone = world.zones[nextNumber];
    const existingSettlement = world.settlements[settlementId];

    assert(
        existingZone?.visited !== true,
        'Cannot alter a region after the crew has already visited it'
    );

    const placeholderRegion = `Uncharted ${geo.label}`;
    const placeholderSettlement = `Uncharted ${geo.label} settlement`;
    const namedRegion = typeof option.regionName === 'string' && option.regionName.trim().length > 0
        ? option.regionName.trim()
        : null;
    const namedSettlement = typeof option.settlementName === 'string' && option.settlementName.trim().length > 0
        ? option.settlementName.trim()
        : null;
    const roadChanged =
        previous.chosenOnwardId !== option.id ||
        existingZone?.geography?.profile !== option.profile ||
        existingZone?.flavor?.id !== flavor.id ||
        (existingZone?.flavor?.customPitch || null) !==
            (option.customPitch || null);

    /*
     * Naming a road is presentation, not world generation.
     * Preserve its prepared spine, onward options and any other saved
     * preparation unless the destination itself actually changed.
     */
    if (!roadChanged && existingZone && existingSettlement) {
        if (namedRegion) {
            existingZone.name = namedRegion;
            existingZone.nameSource = 'established';
        }

        if (namedSettlement) {
            existingSettlement.label = namedSettlement;
            existingSettlement.nameEstablished = true;

            if (state.places?.[locationId]) {
                state.places[locationId].label = namedSettlement;
            }
            if (existingZone.regionMap?.nodes?.[locationId]) {
                existingZone.regionMap.nodes[locationId].label = namedSettlement;
            }
            if (state.currentJourney?.destinationId === locationId) {
                state.currentJourney.destinationLabel = namedSettlement;
            }
        }

        return;
    }

    world.zones[nextNumber] = {
        id: `zone-${nextNumber}`,
        number: nextNumber,
        name: namedRegion || placeholderRegion,
        levelRange: [5 * nextNumber - 4, 5 * nextNumber],
        primarySettlementId: settlementId,
        nameSource: namedRegion ? 'established' : 'pending_arrival',
        visited: false,
        regionStart:
            previous?.geography?.profile === option.profile
                ? previous.regionStart
                : nextNumber,
        geography: {
            profile: option.profile,
            description: geo.label,
            transitionFrom: previous?.geography?.profile || null,
            compatibleNext: [...geo.next]
        },
        flavor: {
            id: flavor.id,
            label: option.flavorLabel || flavor.label,
            hook: option.customPitch || option.flavorHook || flavor.hook,
            rumor: option.rumor || flavor.rumor,
            transitBridge: option.transitBridge || flavor.transitBridge || null,
            customPitch: option.customPitch || null,
            splinterVariant: Boolean(history && history.usedCount > 0),
            previousRegionName: history?.lastRegionName || null
        }
    };

    const nextSettlementLabel = namedSettlement || placeholderSettlement;
    if (!existingSettlement) {
        world.settlements[settlementId] = {
            id: settlementId,
            zone: nextNumber,
            locationId,
            label: nextSettlementLabel,
            primary: true,
            nameEstablished: Boolean(namedSettlement),
            reputationKey: settlementId
        };
    } else {
        existingSettlement.label = nextSettlementLabel;
        existingSettlement.nameEstablished = Boolean(namedSettlement);
    }

    if (state.places?.[locationId]) {
        state.places[locationId].label =
            world.settlements[settlementId].label;
    }

    state.reputation ||= {};
    const repKey = world.settlements[settlementId].reputationKey;
    state.reputation[repKey] ||= { tier: 'Unknown', steps: 0 };

    // Discard pre-warmed stock names only when switching to a different onward road.
    if (roadChanged && state.cosmeticStockNames?.[nextNumber]) {
        delete state.cosmeticStockNames[nextNumber];
    }

    previous.chosenOnwardId = option.id;
}

function ensureOnwardOptions(state, zoneNumber) {
    const zoneRecord = state.world?.zones?.[zoneNumber];
    if (!zoneRecord) return false;

    const nextZone = state.world.zones?.[zoneNumber + 1];
    if (Array.isArray(zoneRecord.onwardOptions) && zoneRecord.onwardOptions.length === 3) {
        if (!zoneRecord.chosenOnwardId && (!nextZone || nextZone.visited !== true)) {
            applyOnwardOptionToNextZone(state, zoneNumber, zoneRecord.onwardOptions[0]);
            return true;
        }
        return false;
    }

    zoneRecord.onwardOptions = buildOnwardOptions(state.world, zoneNumber);

    if (!nextZone || nextZone.visited !== true) {
        applyOnwardOptionToNextZone(state, zoneNumber, zoneRecord.onwardOptions[0]);
    }

    return true;
}

function currentPhysicalRegionDepth(state) {
    const zone = Number(state?.zone || 1);
    const record = state?.world?.zones?.[zone];
    if (record?.regionMap?.enRoute === true) {
        const prev = state?.world?.zones?.[zone - 1];
        if (Number.isInteger(prev?.regionDepth) && prev.regionDepth >= 1) {
            return prev.regionDepth;
        }
    }
    if (
        record?.regionMap?.enRoute !== true &&
        Number.isInteger(record?.regionDepth) &&
        record.regionDepth >= 1
    ) {
        return record.regionDepth;
    }
    const visitedDistinct = Object.values(state?.world?.zones || {}).filter(
        z => z?.visited === true && z.regionMap?.enRoute !== true && !z.continuedFromZone
    ).length;
    return visitedDistinct > 0 ? visitedDistinct : Math.max(1, zone - (record?.regionMap?.enRoute === true ? 1 : 0));
}

function retireUnfinishedZoneBusiness(state, fromZone, reason) {
    let nextState = state;
    const journal = ensureQuestJournal(nextState);
    const unfinished = [...journal.accepted, ...journal.offered].filter(q =>
        (q.msq?.zone ?? q.seed?.zone) === fromZone &&
        ['offered', 'in_progress'].includes(q.status)
    );

    for (const quest of unfinished) {
        if (quest.isMsq && quest.status === 'offered') {
            quest.status = 'abandoned';
            quest.abandonedAtGate = quest.currentGate?.step || 1;
            saveQuestToJournal(nextState, quest);
            if (nextState.activeQuest?.id === quest.id) nextState.activeQuest = null;
        } else {
            const action = quest.status === 'offered'
                ? 'decline' : quest.isMsq ? 'fail' : 'cancel';
            nextState = resolveQuestAction({
                state: nextState,
                questId: quest.id,
                action,
                reason
            }).state;
        }
    }

    const oldZone = savedZoneRecord(nextState, fromZone);
    if (oldZone.msq?.status === 'active') {
        oldZone.msq.status = 'abandoned';
        oldZone.msq.activeQuestId = null;
    }
    for (const lead of Object.values(nextState.leads || {})) {
        if (lead.status === 'known' &&
            nextState.places?.[lead.targetId]?.zone === fromZone) {
            lead.status = 'retired';
        }
    }

    return nextState;
}

function resolveWorldAction(test) {
    assert(
        test.state && typeof test.state === 'object',
        'World action requires saved state'
    );
    assert(
        ['select_onward', 'swerve_onward', 'swerve_depart', 'set_difficulty', 'extend_stay'].includes(test.action),
        `Unsupported world action: ${test.action}`
    );

    let state = clone(test.state);
    ensureWorldRecords(state);

    assert(
        !state.currentJourney &&
        !state.activeInstanceId &&
        !['active', 'spotted'].includes(state.encounter?.status),
        'Finish travel, leave any site, and resolve any encounter first'
    );

    const currentZone = state.world.zones[state.zone];
    const nextZone = state.world.zones[state.zone + 1];

    assert(
        nextZone?.visited !== true,
        'The onward region has already been visited'
    );

    if (test.action === 'extend_stay') {
        const currentSettlement = freeZoneSettlement(state);
        assert(
            currentSettlement,
            'Return to the settlement before extending your stay'
        );
        assert(
            !Array.isArray(state.pendingQuestCompletions) ||
            state.pendingQuestCompletions.length === 0,
            'Confirm pending quest completions before extending your stay'
        );
        assert(
            currentZone?.spine?.established === true,
            'Wait for this region’s story spine to be established before extending your stay'
        );

        const fromZone = state.zone;
        const toZone = fromZone + 1;
        assert(
            ZONES[toZone],
            'Cannot extend stay beyond the supported campaign zone limit'
        );

        state = retireUnfinishedZoneBusiness(
            state,
            fromZone,
            'Began a new act in the same region.'
        );

        const fromZoneRecord = savedZoneRecord(state, fromZone);
        const stayAct = (Number(fromZoneRecord.stayAct) || 1) + 1;
        const originRegionZone = fromZoneRecord.originRegionZone || fromZone;
        const regionDepth = currentPhysicalRegionDepth(state);
        const nextSettlementId = `settlement-z${toZone}-primary`;
        const nextLocationId = `outpost-z${toZone}`;

        const priorActs = [
            ...(Array.isArray(fromZoneRecord.priorActs)
                ? clone(fromZoneRecord.priorActs)
                : []),
            {
                act: Number(fromZoneRecord.stayAct) || 1,
                zone: fromZone,
                msqStatus: fromZoneRecord.msq?.status || 'none',
                publicTension: fromZoneRecord.spine?.publicTension || null,
                hiddenTruth: fromZoneRecord.spine?.hiddenTruth || null,
                bossConcept: fromZoneRecord.spine?.bossConcept || null,
                keyFactions: Array.isArray(fromZoneRecord.spine?.keyFactions)
                    ? [...fromZoneRecord.spine.keyFactions]
                    : [],
                spineLogs: [...new Set([
                    ...(Array.isArray(fromZoneRecord.spineLogs)
                        ? fromZoneRecord.spineLogs.map(entry => entry.text).filter(Boolean)
                        : []),
                    ...((state.chronicles?.regions?.[fromZone]?.beats || [])
                        .map(entry => entry.text)
                        .filter(Boolean))
                ])]
            }
        ];

        const carriedOnwardOptions =
            Array.isArray(fromZoneRecord.onwardOptions) &&
            fromZoneRecord.onwardOptions.length === 3
                ? fromZoneRecord.onwardOptions.map((opt, idx) => ({
                    ...clone(opt),
                    id: `onward-z${toZone}-${idx + 1}`
                }))
                : null;

        state.world.zones[toZone] = {
            id: `zone-${toZone}`,
            number: toZone,
            name: fromZoneRecord.name,
            levelRange: [5 * toZone - 4, 5 * toZone],
            primarySettlementId: nextSettlementId,
            nameSource: fromZoneRecord.nameSource || 'established',
            visited: false,
            regionStart: fromZoneRecord.regionStart ?? fromZone,
            regionDepth,
            originRegionZone,
            continuedFromZone: fromZone,
            stayAct,
            priorActs,
            geography: clone(fromZoneRecord.geography),
            flavor: {
                ...clone(fromZoneRecord.flavor),
                splinterVariant: false
            },
            ...(fromZoneRecord.regionalIdentity
                ? { regionalIdentity: clone(fromZoneRecord.regionalIdentity) }
                : {}),
            ...(carriedOnwardOptions
                ? { onwardOptions: carriedOnwardOptions, chosenOnwardId: null }
                : {})
        };

        state.world.settlements[nextSettlementId] = {
            id: nextSettlementId,
            zone: toZone,
            locationId: nextLocationId,
            label: currentSettlement.label,
            primary: true,
            nameEstablished: currentSettlement.nameEstablished === true,
            reputationKey: currentSettlement.reputationKey,
            canonicalSettlementId:
                currentSettlement.canonicalSettlementId || currentSettlement.id,
            ...(currentSettlement.cast
                ? { cast: clone(currentSettlement.cast) }
                : {})
        };

        state.cosmeticStockNames ||= {};
        const prevCosmetics = state.cosmeticStockNames[fromZone] || {};
        const carriedCosmetics = {};
        for (const [key, value] of Object.entries(prevCosmetics)) {
            if (
                typeof value === 'string' &&
                !key.startsWith('world:') &&
                !key.startsWith('onward:')
            ) {
                carriedCosmetics[key] = value;
            }
        }
        state.cosmeticStockNames[toZone] = carriedCosmetics;

        if (state.shopBriefedZones?.[fromZone]) {
            state.shopBriefedZones[toZone] = true;
        }
        if (state.gmQuestProposals?.pending?.zone === fromZone) {
            state.gmQuestProposals.pending = null;
        }
        if (state.gmQuestProposals?.suppressedZones?.[fromZone] === true) {
            state.gmQuestProposals.suppressedZones[toZone] = true;
        }

        const nextZoneRecord = establishRegionalArrival(
            state,
            fromZone,
            toZone,
            { sameRegionContinuation: true }
        );

        normalizeChroniclesState(state);
        if (!state.chronicles.pendingDepartureZones.includes(fromZone)) {
            state.chronicles.pendingDepartureZones.push(fromZone);
        }

        state.places ||= {};
        state.places[nextLocationId] = {
            id: nextLocationId,
            label: currentSettlement.label,
            zone: toZone,
            settlementId: nextSettlementId,
            kind: 'settlement',
            visited: true
        };

        state.zone = toZone;
        state.currentJourney = null;
        state.activeInstanceId = null;
        state.currentLocationId = nextLocationId;
        state.currentPosition = { nodeId: nextLocationId };
        delete state.curioBriefedForVisit;
        if (
            state.encounter &&
            ['cleared', 'fled', 'dead'].includes(state.encounter.status)
        ) {
            state.encounter = null;
        }

        ensureWorldRecords(state);

        return {
            ok: true,
            created: true,
            action: 'extend_stay',
            fromZone,
            toZone,
            stayAct,
            regionName: zoneDisplayName(state, toZone),
            settlementName: currentSettlement.label,
            difficulty: nextZoneRecord.difficulty,
            baseLevel: nextZoneRecord.baseLevel,
            equipmentLevel: nextZoneRecord.equipmentLevel,
            state
        };
    }

    if (test.action === 'set_difficulty') {
        const diff = ZONE_DIFFICULTIES[test.difficulty];
        assert(diff, `Unknown zone difficulty: ${test.difficulty}`);

        if (currentZone.regionMap?.enRoute === true) {
            const snapshot = regionalProgressionSnapshot(
                state.zone,
                int(state.crew?.level, 'regional entry crew level', 1),
                diff.id
            );
            Object.assign(currentZone, snapshot);
        } else {
            currentZone.onwardDifficulty = diff.id;
        }

        return {
            ok: true,
            action: 'set_difficulty',
            difficulty: diff.id,
            appliedToCurrent: currentZone.regionMap?.enRoute === true,
            state
        };
    }

    if (test.action === 'select_onward') {
        const option = (currentZone.onwardOptions || []).find(
            entry => entry.id === test.optionId
        );
        assert(option, `Unknown onward road: ${test.optionId}`);

        applyOnwardOptionToNextZone(state, state.zone, option);

        return {
            ok: true,
            action: 'select_onward',
            option: clone(option),
            state
        };
    }

    if (test.action === 'swerve_depart') {
        assert(
            !Array.isArray(state.pendingQuestCompletions) ||
            state.pendingQuestCompletions.length === 0,
            'Confirm pending quest completions before swerving to a new region'
        );

        const replacingEnRoute = currentZone.regionMap?.enRoute === true;
        const fromZone = replacingEnRoute
            ? (currentZone.arrivalFrom?.zone ?? Math.max(1, state.zone - 1))
            : state.zone;
        const toZone = replacingEnRoute ? state.zone : state.zone + 1;

        assert(
            ZONES[toZone],
            'Cannot chart beyond the supported campaign zone limit'
        );

        const flavorId = test.flavorId || 'custom';
        const isCustomFlavor = flavorId === 'custom';
        const flavorCard = isCustomFlavor ? null : WORLD_FLAVORS[flavorId];
        assert(
            isCustomFlavor || flavorCard,
            `Unknown flavor card: ${flavorId}`
        );

        const cleanOptionalName = value => {
            if (typeof value !== 'string') return null;
            const cleaned = value
                .replace(/[\r\n]+/g, ' ')
                .replace(/[<>]/g, '')
                .replace(/\s{2,}/g, ' ')
                .trim()
                .slice(0, 60);
            return cleaned.length >= 2 ? cleaned : null;
        };

        const customPitch = typeof test.customPitch === 'string' &&
            test.customPitch.trim().length > 0
            ? test.customPitch
                .replace(/[\r\n]+/g, ' ')
                .replace(/[<>]/g, '')
                .replace(/\s{2,}/g, ' ')
                .trim()
                .slice(0, 500)
            : null;
        const namedRegion = cleanOptionalName(test.regionName);
        const namedSettlement = cleanOptionalName(test.settlementName);

        const fallbackFrom = state.world.zones[fromZone] || currentZone;
        const candidates = nextCandidateProfiles(fallbackFrom);
        const profile = test.profile && WORLD_GEOGRAPHY[test.profile]
            ? test.profile
            : flavorCard
                ? (
                    candidates.find(entry => flavorCard.terrains.includes(entry)) ||
                    flavorCard.terrains[0] ||
                    'valley'
                )
                : 'valley';
        const geo = WORLD_GEOGRAPHY[profile];
        assert(geo, `Unknown geography profile: ${profile}`);

        const allDirections = Object.keys(REGION_ENTRY_DIRECTIONS);
        const direction =
            test.direction && REGION_ENTRY_DIRECTIONS[test.direction]
                ? test.direction
                : worldChoice(state.world, `swerve-dir:${toZone}:${profile}`, allDirections);

        if (!replacingEnRoute) {
            state = retireUnfinishedZoneBusiness(
                state,
                fromZone,
                'Departed on a charted expedition.'
            );
        }

        const nextSettlementId = `settlement-z${toZone}-primary`;
        const nextLocationId = `outpost-z${toZone}`;
        const priorZoneRecord = state.world.zones[fromZone];
        const history = flavorCard ? state.world.flavorHistory?.[flavorCard.id] : null;
        const preservedDifficulty = replacingEnRoute
            ? (currentZone.difficulty || priorZoneRecord?.onwardDifficulty || REGION_PROGRESSION.defaultDifficulty)
            : (priorZoneRecord?.onwardDifficulty || REGION_PROGRESSION.defaultDifficulty);
        const preservedDepth = replacingEnRoute ? currentZone.regionDepth : null;

        // Clean any stale nodes or unvisited onward zone placeholders before rebuilding.
        if (state.places) {
            delete state.places[nextLocationId];
            for (const key of Object.keys(state.places)) {
                if (key.startsWith(`region-z${toZone}-`)) {
                    delete state.places[key];
                }
            }
        }
        if (replacingEnRoute) {
            const staleNext = toZone + 1;
            if (state.world.zones[staleNext]?.visited !== true) {
                delete state.world.zones[staleNext];
                delete state.world.settlements[`settlement-z${staleNext}-primary`];
                if (Array.isArray(state.routeEdges)) {
                    const staleOutpost = `outpost-z${staleNext}`;
                    state.routeEdges = state.routeEdges.filter(
                        edge => edge.fromId !== staleOutpost && edge.toId !== staleOutpost
                    );
                }
            }
        }
        if (state.cosmeticStockNames?.[toZone]) {
            delete state.cosmeticStockNames[toZone];
        }

        const flavorRecord = isCustomFlavor
            ? {
                id: 'custom',
                label: customPitch ? 'Charted Region (Custom)' : `Charted ${geo.label}`,
                hook: customPitch || `A distant ${geo.label} charted across Aethermoor’s post-Calamity frontier.`,
                rumor: customPitch || `Player-charted ${geo.label} reached by long-haul passage.`,
                transitBridge: null,
                customPitch,
                splinterVariant: false,
                previousRegionName: null,
                swerved: true
            }
            : {
                id: flavorCard.id,
                label: customPitch ? `Custom · ${flavorCard.label}` : flavorCard.label,
                hook: customPitch || flavorCard.hook,
                rumor: customPitch || flavorCard.rumor,
                transitBridge: flavorCard.transitBridge || null,
                customPitch,
                splinterVariant: Boolean(history && history.usedCount > 0),
                previousRegionName: history?.lastRegionName || null,
                swerved: true
            };

        state.world.zones[toZone] = {
            id: `zone-${toZone}`,
            number: toZone,
            name: namedRegion || `Uncharted ${geo.label}`,
            levelRange: [5 * toZone - 4, 5 * toZone],
            primarySettlementId: nextSettlementId,
            nameSource: namedRegion ? 'established' : 'pending_arrival',
            visited: false,
            regionStart: toZone,
            geography: {
                profile,
                description: geo.label,
                transitionFrom: null,
                compatibleNext: [...geo.next]
            },
            flavor: flavorRecord,
            arrivalFrom: {
                zone: fromZone,
                direction,
                swerved: true,
                longHaul: true
            }
        };

        state.world.settlements[nextSettlementId] = {
            id: nextSettlementId,
            zone: toZone,
            locationId: nextLocationId,
            label: namedSettlement || `Uncharted ${geo.label} settlement`,
            primary: true,
            nameEstablished: Boolean(namedSettlement),
            reputationKey: nextSettlementId
        };

        state.reputation ||= {};
        state.reputation[nextSettlementId] ||= { tier: 'Unknown', steps: 0 };

        if (replacingEnRoute) {
            const snapshot = regionalProgressionSnapshot(
                toZone,
                int(state.crew?.level, 'regional entry crew level', 1),
                preservedDifficulty
            );
            Object.assign(state.world.zones[toZone], snapshot);
            state.world.zones[toZone].regionDepth =
                Number.isInteger(preservedDepth)
                    ? preservedDepth
                    : currentPhysicalRegionDepth({ zone: fromZone, world: state.world }) + 1;
            state.world.zones[toZone].visited = true;
        } else {
            establishRegionalArrival(state, fromZone, toZone, { deferLandfall: true });
            normalizeChroniclesState(state);
            if (!state.chronicles.pendingDepartureZones.includes(fromZone)) {
                state.chronicles.pendingDepartureZones.push(fromZone);
            }
        }

        state.zone = toZone;
        state.currentJourney = null;
        state.activeInstanceId = null;
        delete state.curioBriefedForVisit;
        if (state.gmQuestProposals) state.gmQuestProposals.pending = null;
        if (
            state.encounter &&
            ['cleared', 'fled', 'dead'].includes(state.encounter.status)
        ) {
            state.encounter = null;
        }

        // Long-haul travel heals Q'tik and reforms loose weasels (never Tansy's persistent Veil).
        if (state.crew?.qtik?.hp > 0 && state.crew?.tansy?.hp > 0) {
            const stats = derived(state.crew);
            state.crew.qtik.hp = stats.qtikMaxHp;
            const totalSlots = 3 + Math.floor((state.crew.level || 1) / 2);
            const looseCap = Math.max(0, totalSlots - shadowMechanics(state.crew).slots);
            if (state.crew.weasels) {
                state.crew.weasels.max = totalSlots;
                if (state.crew.weasels.active < looseCap) {
                    state.crew.weasels.active = looseCap;
                }
            }
        }

        ensureWorldRecords(state);
        const entrance = installRegionalEntrance(state, toZone, direction, {
            featureNote: 'Long-haul arrival point (charted expedition)'
        });
        state.world.zones[toZone].regionMap.enRoute = true;
        state.currentLocationId = entrance.id;
        state.currentPosition = { nodeId: entrance.id };

        return {
            ok: true,
            created: true,
            action: 'swerve_depart',
            replacedEnRoute: replacingEnRoute,
            fromZone,
            toZone,
            direction,
            arrivalDirection: state.world.zones[toZone].regionMap.entryDirection,
            regionName: zoneDisplayName(state, toZone),
            settlementName: state.world.settlements[nextSettlementId].label,
            state
        };
    }

    const flavorId = test.flavorId || 'frontier';
    const flavor = WORLD_FLAVORS[flavorId];
    assert(flavor, `Unknown flavor card: ${flavorId}`);

    const customPitch = typeof test.customPitch === 'string' &&
        test.customPitch.trim().length > 0
        ? test.customPitch.trim().slice(0, 500)
        : null;

    const candidates = nextCandidateProfiles(currentZone);
    let profile = test.profile && WORLD_GEOGRAPHY[test.profile]
        ? test.profile
        : candidates.find(entry => flavor.terrains.includes(entry)) ||
          flavor.terrains[0] ||
          candidates[0];

    const slotIndex = Math.max(
        0,
        (currentZone.onwardOptions || []).findIndex(
            entry => entry.id === test.optionId
        )
    );
    const existing = currentZone.onwardOptions[slotIndex];
    const swerved = {
        id: existing?.id || `onward-z${state.zone}-${slotIndex + 1}`,
        direction: existing?.direction || ONWARD_DIRECTIONS[slotIndex],
        profile,
        geographyLabel: WORLD_GEOGRAPHY[profile].label,
        flavorId: flavor.id,
        flavorLabel: customPitch ? `Custom · ${flavor.label}` : flavor.label,
        flavorHook: customPitch || flavor.hook,
        rumor: customPitch || flavor.rumor,
        transitBridge: flavor.transitBridge || null,
        customPitch,
        regionName: null,
        settlementName: null,
        swerved: true
    };
    currentZone.onwardOptions[slotIndex] = swerved;
    const currentZoneNames = state.cosmeticStockNames?.[state.zone];
    if (currentZoneNames) {
        delete currentZoneNames[`onward:${slotIndex + 1}:region`];
        delete currentZoneNames[`onward:${slotIndex + 1}:settlement`];
    }
    applyOnwardOptionToNextZone(state, state.zone, swerved);

    return {
        ok: true,
        action: 'swerve_onward',
        option: clone(swerved),
        state
    };
}

function applyLandfallSideEffects(state, zoneNumber) {
    const world = state.world;
    const destination = world?.zones?.[zoneNumber];
    if (!destination) return;

    const flavor = destination.flavor;
    if (
        flavor?.id &&
        flavor.id !== 'frontier' &&
        flavor.id !== 'custom'
    ) {
        world.flavorHistory ||= {};
        const prior = world.flavorHistory[flavor.id];

        flavor.splinterVariant = Boolean(
            prior && prior.usedCount > 0
        );
        flavor.previousRegionName =
            prior?.lastRegionName || null;

        world.flavorHistory[flavor.id] = {
            usedCount: (prior?.usedCount || 0) + 1,
            lastZone: zoneNumber,
            lastRegionName:
                destination.nameSource === 'established'
                    ? destination.name
                    : null
        };
    }

    const startingSteps = startingReputationSteps(state.crew);
    if (startingSteps > 0) {
        const settlement =
            world.settlements[destination.primarySettlementId];

        if (settlement) {
            state.reputation ||= {};
            state.reputation[settlement.reputationKey] ||= {
                tier: 'Unknown',
                steps: 0
            };

            applyReputationSteps(
                state.reputation[settlement.reputationKey],
                startingSteps,
                settlement.reputationKey
            );
        }
    }
}

function completeEnRouteLandfall(state, zoneRecord) {
    if (zoneRecord?.regionMap?.enRoute !== true) return null;

    zoneRecord.regionMap.enRoute = false;
    applyLandfallSideEffects(state, zoneRecord.number);

    state.stats ||= {};
    if (zoneRecord.flavor?.swerved === true) {
        state.stats.offRoader = true;
    }

    return {
        toZone: zoneRecord.number,
        toRegion: zoneDisplayName(state, zoneRecord.number),
        toGeography: zoneRecord.geography?.description || null,
        arrivalDirection: zoneRecord.regionMap.entryDirection || 'outer',
        settlementLabel: savedPrimarySettlement(state, zoneRecord.number).label,
        flavor: zoneRecord.flavor ? clone(zoneRecord.flavor) : null,
        populace: clone(zoneSpineBlueprint(state.world, zoneRecord.number).populace)
    };
}

/*
 * Establish the progression of a newly visited region exactly once.
 *
 * Both physical border crossings, same-region continuations, charted
 * expeditions and historical saved journeys use this transaction.
 * Preparing an onward destination must never count as arrival, consume
 * flavor history or establish progression.
 *
 * Starting reputation privileges apply only on physical first arrival
 * at a new region, never on a same-region continuation. When a charted
 * expedition begins in enRoute transit, flavor history and starting
 * reputation wait for completeEnRouteLandfall() on the first map step.
 */
function establishRegionalArrival(
    state,
    fromZone,
    destinationZone,
    { sameRegionContinuation = false, deferLandfall = false } = {}
) {
    const world = state.world;
    const previous = world?.zones?.[fromZone];
    const destination = world?.zones?.[destinationZone];

    assert(
        previous && destination,
        'Regional arrival requires established world records'
    );

    assert(
        destinationZone === fromZone + 1,
        'Regional arrival must follow the next onward region'
    );

    assert(
        destination.visited !== true,
        'Regional progression has already been established'
    );

    const requestedDifficulty =
        previous.onwardDifficulty ||
        REGION_PROGRESSION.defaultDifficulty;

    const difficulty =
        ZONE_DIFFICULTIES[requestedDifficulty]?.id ===
        requestedDifficulty
            ? requestedDifficulty
            : REGION_PROGRESSION.defaultDifficulty;

    const snapshot = regionalProgressionSnapshot(
        destinationZone,
        int(state.crew?.level, 'regional entry crew level', 1),
        difficulty
    );

    const prevDepth = Number.isInteger(previous.regionDepth)
        ? previous.regionDepth
        : currentPhysicalRegionDepth({ zone: fromZone, world });

    Object.assign(destination, snapshot);
    destination.regionDepth = sameRegionContinuation
        ? prevDepth
        : prevDepth + 1;
    destination.visited = true;

    if (!sameRegionContinuation && !deferLandfall) {
        applyLandfallSideEffects(state, destinationZone);
    }

    return destination;
}

function ensureWorldRecords(state) {
    let changed = false;

    if (!state.world) {
        state.world = {
            version: WORLD_SCHEMA_VERSION,
            seed: createWorldSeed(),
            zones: {},
            settlements: {},
            flavorHistory: {}
        };

        changed = true;
    }

    const world = state.world;

    assert(
        world.version === WORLD_SCHEMA_VERSION,
        'Unsupported saved world version'
    );
    assert(
        Number.isInteger(world.seed) && world.seed > 0,
        'Saved world seed is invalid'
    );

    world.zones ||= {};
    world.settlements ||= {};
    if (!world.flavorHistory) {
        world.flavorHistory = {};
        changed = true;
    }

    int(state.zone, 'world zone', 1);

    const lastZone = state.zone + 1;

    for (let number = 1; number <= lastZone; number++) {
        if (world.zones[number]) {
            continue;
        }

        const previous = world.zones[number - 1];
        const override = WORLD_ZONE_OVERRIDES[number] || {};
        const profile = override.profile ||
            nextCandidateProfiles(previous)[0] ||
            'valley';
        const geography = WORLD_GEOGRAPHY[profile];
        assert(geography, `Unknown geography profile: ${profile}`);

        const flavor = WORLD_FLAVORS[override.flavorId || 'frontier'];
        const settlementId = `settlement-z${number}-primary`;
        const locationId = `outpost-z${number}`;
        const established = override.settlementNameEstablished === true;

        const visitedNow = number <= state.zone;

        /*
         * Fresh campaigns establish Thornhaven directly.
         * Unvisited onward records receive no progression snapshot;
         * actual first arrival owns it (establishRegionalArrival).
         */
        const progression =
            visitedNow &&
            number === REGION_PROGRESSION.introductoryZone
                ? regionalProgressionSnapshot(
                    number,
                    REGION_PROGRESSION.introductoryLevel
                )
                : {};

        world.zones[number] = {
            id: `zone-${number}`,
            number,
            name: override.regionName || `Uncharted ${geography.label}`,
            levelRange: [5 * number - 4, 5 * number],
            ...progression,
            primarySettlementId: settlementId,
            nameSource: established ? 'established' : 'pending_arrival',
            visited: visitedNow,
            regionStart:
                previous?.geography?.profile === profile
                    ? previous.regionStart
                    : number,
            geography: {
                profile,
                description: geography.label,
                transitionFrom: previous?.geography?.profile || null,
                compatibleNext: [...geography.next]
            },
            flavor: {
                id: flavor.id,
                label: flavor.label,
                hook: flavor.hook,
                rumor: flavor.rumor,
                transitBridge: flavor.transitBridge || null,
                customPitch: null,
                splinterVariant: false,
                previousRegionName: null
            }
        };

        world.settlements[settlementId] = {
            id: settlementId,
            zone: number,
            locationId,
            label: override.settlementName ||
                `Uncharted ${geography.label} settlement`,
            primary: true,
            nameEstablished: established,
            reputationKey: established
                ? override.settlementName
                : settlementId
        };

        changed = true;
    }

    if (ensureOnwardOptions(state, state.zone)) {
        changed = true;
    }

    if (!state.reputation) {
        state.reputation = {};
        changed = true;
    }

    for (const settlement of Object.values(world.settlements)) {
        if (!state.reputation[settlement.reputationKey]) {
            state.reputation[settlement.reputationKey] = {
                tier: 'Unknown',
                steps: 0
            };
            changed = true;
        }
    }

    /*
     * Connect neighboring primary settlements. These are abstract travel
     * segments, not time estimates. Existing edges are never replaced.
     */
    state.routeEdges ||= [];

    assert(
        Array.isArray(state.routeEdges),
        'state.routeEdges must be an array'
    );

    const generatedZoneNumbers =
        Object.keys(world.zones)
            .map(Number)
            .filter(Number.isInteger)
            .sort((a, b) => a - b);

    for (const number of generatedZoneNumbers) {
        const nextNumber = number + 1;

        if (!world.zones[nextNumber]) continue;

        const fromSettlement =
            world.settlements[
                world.zones[number].primarySettlementId
            ];

        const toSettlement =
            world.settlements[
                world.zones[nextNumber].primarySettlementId
            ];

        if (!fromSettlement || !toSettlement) continue;

        const exists = state.routeEdges.some(edge =>
            (
                edge.fromId === fromSettlement.locationId &&
                edge.toId === toSettlement.locationId
            ) ||
            (
                edge.fromId === toSettlement.locationId &&
                edge.toId === fromSettlement.locationId
            )
        );

        if (!exists) {
            state.routeEdges.push({
                fromId: fromSettlement.locationId,
                toId: toSettlement.locationId,
                length: 3,
                kind: 'zone_transition',
                fromZone: number,
                toZone: nextNumber
            });
            changed = true;
        }
    }

    /*
     * A known rumor destination must be reachable through the route graph,
     * otherwise World can show the rumor but cannot offer a travel command.
     */
    for (const lead of Object.values(state.leads || {})) {
        if (
            lead?.kind !== 'rumor' ||
            lead.status !== 'known' ||
            lead.targetType !== 'place' ||
            lead.testOnly === true
        ) {
            continue;
        }

        const place = state.places?.[lead.targetId];
        const zone = Number(place?.zone);
        const zoneRecord = world.zones[zone];

        if (
            !place ||
            !Number.isInteger(zone) ||
            !zoneRecord
        ) {
            continue;
        }

        const settlement =
            world.settlements[zoneRecord.primarySettlementId];

        if (
            !settlement?.locationId ||
            settlement.locationId === place.id
        ) {
            continue;
        }

        const alreadyConnected = state.routeEdges.some(edge =>
            edge.fromId === place.id ||
            edge.toId === place.id
        );

        if (alreadyConnected) {
            continue;
        }

        state.routeEdges.push({
            fromId: settlement.locationId,
            toId: place.id,
            length: 2,
            kind: 'rumor_site_access',
            fromZone: zone,
            toZone: zone
        });

        changed = true;
    }

    if (ensureRegionalMap(state, state.zone)) {
        changed = true;
    }

    /*
     * The zone dungeon plan requires the regional map (its entrance and
     * clue anchors are map nodes), so it is established only after the
     * map exists and before the known instance consumes the plan.
     */
    if (ensureZoneDungeon(state, state.zone)) {
        changed = true;
    }

    if (ensureKnownInstance(state)) {
        changed = true;
    }

    /*
     * Final ownership normalization: consolidate equivalent Matrix
     * stacks and validate permanent equipment identity across worn
     * gear and the bag. One pass after all world generators covers
     * every record touched above.
     */
    if (ensureEquipmentInventory(state)) {
        changed = true;
    }

    if (normalizeChroniclesState(state)) {
        changed = true;
    }

    return changed;
}

/*
 * Shared ownership boundary for permanent equipment and materials.
 *
 * Consolidates equivalent Matrix stacks and validates that every
 * owned item carries a well-formed, unique permanent identity.
 * Neither pass changes combat statistics, current HP, silver,
 * Matrix power, achievement eligibility or campaign RNG.
 */

function ensureEquipmentInventory(state) {
    assert(
        state &&
        typeof state === 'object' &&
        state.inventory &&
        typeof state.inventory === 'object' &&
        !Array.isArray(state.inventory),
        'Equipment inventory requires saved campaign inventory'
    );

    const materialsChanged = normalizeMatrixInventory(
        state.inventory
    );

    const identitiesChanged = normalizeEquipmentIdentities(
        state
    );

    const suppliesChanged = normalizeSuppliesInventory(
        state.inventory
    );

    return materialsChanged || identitiesChanged || suppliesChanged;
}

const REGION_DIRECTION_VECTORS = {
    East:      { dx: 1,  dy: 0  },
    Northeast: { dx: 1,  dy: -1 },
    North:     { dx: 0,  dy: -1 },
    Northwest: { dx: -1, dy: -1 },
    West:      { dx: -1, dy: 0  }
};

/*
 * Regional topography is deterministic world generation.
 * No combat, treasure, encounter or social RNG is consumed here.
 *
 * The layout revision is independent from the regional event schema.
 * Existing saved maps retain their exact topology, node identities,
 * discoveries, entrances, quest destinations and exploration progress.
 */
const REGION_LAYOUT_REVISION = 4;

const REGION_ENTRY_DIRECTIONS = {
    North:     { label: 'South',     dx: 0,  dy: 1 },
    Northeast: { label: 'Southwest', dx: -1, dy: 1 },
    East:      { label: 'West',      dx: -1, dy: 0 },
    Southeast: { label: 'Northwest', dx: -1, dy: -1 },
    South:     { label: 'North',     dx: 0,  dy: -1 },
    Southwest: { label: 'Northeast', dx: 1,  dy: -1 },
    West:      { label: 'East',      dx: 1,  dy: 0 },
    Northwest: { label: 'Southeast', dx: 1,  dy: 1 }
};

/*
 * Arrival is a separate geographical leaf, not a fourth onward road.
 * Existing wilderness events, settlement placement and three outbound
 * roads remain untouched. The entrance is excluded from Cartographer.
 * Regional travel is intentionally forward-only.
 */
function installRegionalEntrance(state, zone, direction, { featureNote = null } = {}) {
    const record = savedZoneRecord(state, zone);
    const map = record.regionMap;
    const vector = REGION_ENTRY_DIRECTIONS[direction];
    assert(map?.nodes && vector, 'Invalid regional entrance');

    if (map.entryNodeId) return map.nodes[map.entryNodeId];

    const nodes = Object.values(map.nodes);
    const occupied = new Set(nodes.map(n => `${n.x},${n.y}`));
    const wild = nodes.filter(n => n.kind === 'wild');
    const distances = regionalMapDistances(map.nodes, map.hubId);
    const xs = wild.map(n => n.x);
    const ys = wild.map(n => n.y);
    const centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
    const centerY = (Math.min(...ys) + Math.max(...ys)) / 2;
    const candidates = [];

    for (const parent of wild) {
        for (const step of REGION_CARDINAL_STEPS) {
            if (step.dx * vector.dx + step.dy * vector.dy <= 0) continue;
            const x = parent.x + step.dx;
            const y = parent.y + step.dy;
            if (occupied.has(`${x},${y}`)) continue;

            const projection =
                (x - centerX) * vector.dx +
                (y - centerY) * vector.dy;
            const perpendicular = Math.abs(
                (x - centerX) * vector.dy -
                (y - centerY) * vector.dx
            );
            const score = projection * 12 - perpendicular * 2 +
                Math.min(5, distances[parent.id] || 0) +
                (worldSelectionHash(
                    `${state.world.seed}:arrival:${zone}:${x}:${y}`
                ) % 100) / 100;

            candidates.push({ parent, x, y, score });
        }
    }

    candidates.sort((a, b) => b.score - a.score);
    const chosen = candidates[0];
    assert(chosen, 'No suitable regional entrance could be placed');

    const id = `region-z${zone}-entry`;
    const label = `${vector.label} Arrival Road`;
    const entrance = {
        id,
        label,
        x: chosen.x,
        y: chosen.y,
        kind: 'border',
        entryOnly: true,
        terrainId: chosen.parent.terrainId,
        exits: [chosen.parent.id],
        explored: true,
        instanceId: null,
        onwardOptionId: null,
        seededEvent: null,
        seededConsumed: true,
        featureNote: featureNote || 'Arrival road from the previous region'
    };

    map.nodes[id] = entrance;
    chosen.parent.exits.push(id);
    map.entryNodeId = id;
    map.entryDirection = vector.label;
    map.settlementReached = false;
    map.nodes[map.hubId].explored = false;
    state.places[map.hubId].visited = false;
    state.places[id] = {
        id, label, zone,
        kind: 'region_border',
        terrainId: entrance.terrainId,
        visited: true
    };

    assert(
        Object.keys(regionalMapDistances(map.nodes, id)).length ===
            Object.keys(map.nodes).length,
        'Regional entrance is disconnected'
    );
    return entrance;
}

const REGION_CARDINAL_STEPS = [
    { dx: 0, dy: -1 },
    { dx: 1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 }
];

/*
 * Regional adventures are selected once at physical map creation.
 *
 * The MSQ owns the sole regional Boss. A Showdown has no separate
 * regional dungeon. Strongholds and Dungeons materialize their rooms
 * only when their climax is accepted.
 *
 * Existing maps without an adventure record retain their historical
 * dungeon, entrance, clues and quest records.
 */
const REGION_ADVENTURE_VERSION = 1;

const REGION_ADVENTURE_FORMATS = {
    showdown: {
        id: 'showdown',
        label: 'Overland Showdown',
        outdoorElites: 2
    },
    stronghold: {
        id: 'stronghold',
        label: 'Stronghold',
        outdoorElites: 1
    },
    dungeon: {
        id: 'dungeon',
        label: 'Great Dungeon',
        outdoorElites: 0
    }
};

function buildRegionalAdventure(world, zone) {
    const formats = Object.values(REGION_ADVENTURE_FORMATS);

    const selected = formats[
        worldHash(
            `${world.seed}:regional-adventure-v1:${zone}`
        ) % formats.length
    ];

    return {
        version: REGION_ADVENTURE_VERSION,
        climaxMode: selected.id,
        outdoorElites: selected.outdoorElites,
        climaxQuestId: null,
        climaxAccepted: false
    };
}

function regionalAdventure(state, zone = state.zone) {
    const adventure =
        state.world?.zones?.[zone]?.regionMap?.adventure;

    return adventure?.version === REGION_ADVENTURE_VERSION
        ? adventure
        : null;
}

function reservedRegionalObjectiveId(state, zone = state.zone) {
    const record = state.world?.zones?.[zone];

    return record?.dungeon?.entranceNodeId ||
        (
            record?.regionMap?.adventure
                ? record.regionMap.knownInstanceNodeId
                : null
        ) ||
        null;
}

function regionalMapDistances(nodes, startId) {
    const distances = { [startId]: 0 };
    const queue = [startId];

    for (let index = 0; index < queue.length; index++) {
        const id = queue[index];

        for (const nextId of nodes[id]?.exits || []) {
            if (distances[nextId] !== undefined) continue;
            distances[nextId] = distances[id] + 1;
            queue.push(nextId);
        }
    }

    return distances;
}

function buildRegionalTopography({
    seed,
    zone,
    profile,
    settlement,
    options
}) {
    const config =
        REGION_GEOGRAPHY_PROFILES[profile] ||
        REGION_GEOGRAPHY_PROFILES.valley;

    const hash = salt => worldSelectionHash(`${seed}:${salt}`);

    const topology = config.layouts[
        hash('layout-family') % config.layouts.length
    ];

    const layout = REGION_LAYOUTS[topology];
    assert(layout?.masks?.length, `Missing regional layout: ${topology}`);

    const maskIndex = hash('layout-mask') % layout.masks.length;
    const mask = layout.masks[maskIndex];

    const flipX = hash('flip-x') % 2 === 0 ? 1 : -1;
    const flipY = hash('flip-y') % 2 === 0 ? 1 : -1;
    const transpose = hash('transpose') % 2 === 0;

    const coordKey = (x, y) => `${x},${y}`;
    const points = [];
    const occupied = new Map();

    function addPoint(x, y) {
        const key = coordKey(x, y);
        assert(!occupied.has(key), `Duplicate regional coordinate: ${key}`);

        const point = { x, y };
        occupied.set(key, point);
        points.push(point);
        return point;
    }

    for (let row = 0; row < mask.length; row++) {
        for (let column = 0; column < mask[row].length; column++) {
            if (mask[row][column] !== '#') continue;

            const x = transpose ? row : column;
            const y = transpose ? column : row;

            addPoint(x * flipX, y * flipY);
        }
    }

    const targetInterior = 23 + hash('target-interior') % 5;

    /*
     * Layout masks are deliberately small. Grow additional locations
     * near their edges. Reserve narrower branches for corridors and
     * denser pockets for clustered geography.
     */
    assert(
        points.length >= 20 && points.length <= 27,
        `Unexpected regional mask size: ${points.length}`
    );

    const initialXs = points.map(point => point.x);
    const initialYs = points.map(point => point.y);

    const bounds = {
        minX: Math.min(...initialXs) - 1,
        maxX: Math.max(...initialXs) + 1,
        minY: Math.min(...initialYs) - 1,
        maxY: Math.max(...initialYs) + 1
    };

    const neighborPoints = (x, y) =>
        REGION_CARDINAL_STEPS
            .map(dir =>
                occupied.get(coordKey(x + dir.dx, y + dir.dy))
            )
            .filter(Boolean);

    while (points.length < targetInterior) {
        const candidates = new Map();

        for (const point of points) {
            for (const dir of REGION_CARDINAL_STEPS) {
                const x = point.x + dir.dx;
                const y = point.y + dir.dy;
                const key = coordKey(x, y);

                if (
                    occupied.has(key) ||
                    candidates.has(key) ||
                    x < bounds.minX || x > bounds.maxX ||
                    y < bounds.minY || y > bounds.maxY
                ) {
                    continue;
                }

                const neighbors = neighborPoints(x, y).length;

                candidates.set(key, { x, y, neighbors });
            }
        }

        const all = [...candidates.values()];
        assert(all.length > 0, 'Regional layout cannot grow further');

        const preferred = all.filter(candidate =>
            topology === 'corridor'
                ? candidate.neighbors === 1
                : topology === 'clustered'
                    ? candidate.neighbors >= 2
                    : candidate.neighbors <= 2
        );

        const pool = preferred.length > 0 ? preferred : all;
        const chosen = pool[
            hash(`growth:${points.length}`) % pool.length
        ];

        addPoint(chosen.x, chosen.y);
    }

    /*
     * Settlement placement varies independently from the orientation.
     * Corridors favor an approach near one end. Broad regions can be
     * central or offset. The settlement always has multiple exits so
     * a new campaign can immediately choose where to explore.
     */
    const xs = points.map(point => point.x);
    const ys = points.map(point => point.y);
    const centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
    const centerY = (Math.min(...ys) + Math.max(...ys)) / 2;

    const distanceFromCenter = point =>
        Math.abs(point.x - centerX) +
        Math.abs(point.y - centerY);

    const settlementMode =
        topology === 'corridor'
            ? 'edge'
            : hash('settlement-mode') % 3 === 0
                ? 'offset'
                : 'central';

    const degreeCandidates = points.filter(point =>
        neighborPoints(point.x, point.y).length >= 2
    );

    const settlementCandidates =
        degreeCandidates.length > 0 ? degreeCandidates : points;

    const sortedSettlements = [...settlementCandidates].sort((a, b) => {
        const da = distanceFromCenter(a);
        const db = distanceFromCenter(b);

        const difference = settlementMode === 'central'
            ? da - db
            : settlementMode === 'edge'
                ? db - da
                : Math.abs(da - 2.5) - Math.abs(db - 2.5);

        return difference ||
            hash(`town:${a.x}:${a.y}`) -
            hash(`town:${b.x}:${b.y}`);
    });

    const townPoint = sortedSettlements[
        hash('settlement-pick') % Math.min(3, sortedSettlements.length)
    ];

    const nodes = {};
    let seq = 1;

    for (const point of points) {
        point.id = point === townPoint
            ? settlement.locationId
            : `region-z${zone}-n${seq++}`;

        const isTown = point === townPoint;

        nodes[point.id] = {
            id: point.id,
            x: point.x - townPoint.x,
            y: point.y - townPoint.y,
            kind: isTown ? 'settlement' : 'wild',
            label: isTown ? settlement.label : 'Unexplored ground',
            exits: [],
            explored: isTown,
            instanceId: null,
            onwardOptionId: null,
            seededEvent: null,
            seededConsumed: false,
            featureNote: null
        };
    }

    function linkNodes(aId, bId) {
        if (!nodes[aId].exits.includes(bId)) {
            nodes[aId].exits.push(bId);
        }

        if (!nodes[bId].exits.includes(aId)) {
            nodes[bId].exits.push(aId);
        }
    }

    /*
     * Orthogonal links cannot cross one another. Every original mask
     * is connected and all extra growth adjoins existing ground.
     */
    for (const point of points) {
        for (const neighbor of neighborPoints(point.x, point.y)) {
            linkNodes(point.id, neighbor.id);
        }
    }

    const interiorDistances = regionalMapDistances(
        nodes,
        settlement.locationId
    );

    assert(
        Object.keys(interiorDistances).length === points.length,
        `Disconnected regional layout: ${topology}/${maskIndex}`
    );

    /*
     * Attach three independent Border leaves at the appropriate
     * geographical extremities. Their stable onwardOptionId continues
     * to drive Crossroads selection and interregional travel.
     *
     * A diagonal destination can use either exposed cardinal side of
     * the corresponding corner. Border links remain orthogonal.
     */
    const usedBorderParents = new Set();

    for (const [branchIndex, option] of options.entries()) {
        const vector =
            REGION_DIRECTION_VECTORS[option.direction] ||
            REGION_DIRECTION_VECTORS.East;

        const preferredDirections = REGION_CARDINAL_STEPS.filter(dir =>
            dir.dx * vector.dx + dir.dy * vector.dy > 0
        );

        const candidates = [];

        for (const point of points) {
            if (point === townPoint) continue;

            for (const dir of preferredDirections) {
                const x = point.x + dir.dx;
                const y = point.y + dir.dy;

                if (occupied.has(coordKey(x, y))) continue;

                const projection =
                    (x - centerX) * vector.dx +
                    (y - centerY) * vector.dy;

                const perpendicular = Math.abs(
                    (x - centerX) * vector.dy -
                    (y - centerY) * vector.dx
                );

                const score =
                    projection * 10 -
                    perpendicular * 2 +
                    (interiorDistances[point.id] || 0) -
                    (usedBorderParents.has(point.id) ? 30 : 0) +
                    (hash(`border:${branchIndex}:${x}:${y}`) % 100) / 100;

                candidates.push({ point, x, y, score });
            }
        }

        candidates.sort((a, b) => b.score - a.score);
        const chosen = candidates[0];

        assert(
            chosen,
            `Cannot attach ${option.direction} regional border`
        );

        const id = `region-z${zone}-n${seq++}`;

        nodes[id] = {
            id,
            x: chosen.x - townPoint.x,
            y: chosen.y - townPoint.y,
            kind: 'border',
            label: `${option.direction} Border`,
            exits: [],
            explored: false,
            instanceId: null,
            onwardOptionId: option.id,
            seededEvent: 'passing_vignette',
            seededConsumed: false,
            featureNote: null
        };

        occupied.set(coordKey(chosen.x, chosen.y), { id });
        usedBorderParents.add(chosen.point.id);
        linkNodes(chosen.point.id, id);
    }

    /*
     * Assign coherent terrain regions through graph-distance clusters.
     * Each terrain starts at a distinct, well-separated anchor. Every
     * wild tile adopts the nearest anchor's terrain, producing forests,
     * shorelines and ridges that extend across neighboring locations.
     */
    const wild = Object.values(nodes).filter(
        node => node.kind === 'wild'
    );

    const terrainPool = [...config.terrains];

    for (let i = terrainPool.length - 1; i > 0; i--) {
        const j = hash(`terrain-shuffle:${i}`) % (i + 1);
        [terrainPool[i], terrainPool[j]] =
            [terrainPool[j], terrainPool[i]];
    }

    const terrainCount = Math.min(
        terrainPool.length,
        3 + hash('terrain-count') % 3
    );

    const anchors = [];

    for (let index = 0; index < terrainCount; index++) {
        const available = wild.filter(
            node => !anchors.some(anchor => anchor.id === node.id)
        );

        let selected;

        if (index === 0) {
            selected = available[
                hash('terrain-first') % available.length
            ];
        } else {
            const distanceToNearest = node =>
                Math.min(...anchors.map(anchor =>
                    anchor.distances[node.id] ?? Infinity
                ));

            available.sort((a, b) =>
                distanceToNearest(b) - distanceToNearest(a) ||
                hash(`terrain-anchor:${index}:${a.id}`) -
                hash(`terrain-anchor:${index}:${b.id}`)
            );

            selected = available[
                hash(`terrain-spread:${index}`) %
                Math.min(2, available.length)
            ];
        }

        anchors.push({
            id: selected.id,
            terrainId: terrainPool[index],
            distances: regionalMapDistances(nodes, selected.id)
        });
    }

    const nameCounts = new Map();

    for (const node of wild) {
        const nearest = [...anchors].sort((a, b) =>
            a.distances[node.id] - b.distances[node.id] ||
            hash(`terrain-tie:${a.id}`) -
            hash(`terrain-tie:${b.id}`)
        )[0];

        node.terrainId = nearest.terrainId;

        const terrain = REGION_TERRAINS[node.terrainId];
        assert(terrain, `Unknown terrain: ${node.terrainId}`);

        const name = terrain.names[
            hash(`terrain-name:${node.id}`) % terrain.names.length
        ];

        const count = (nameCounts.get(name) || 0) + 1;
        nameCounts.set(name, count);

        node.label = count > 1 ? `${name} ${count}` : name;
    }

    /*
     * Validate the complete graph before installing it into saved
     * world state. A malformed mask must never strand an expedition.
     */
    const allNodes = Object.values(nodes);
    const reachable = regionalMapDistances(nodes, settlement.locationId);

    assert(
        allNodes.length >= 26 && allNodes.length <= 30,
        `Regional node budget violated: ${allNodes.length}`
    );

    assert(
        Object.keys(reachable).length === allNodes.length,
        'Regional map contains unreachable locations'
    );

    assert(
        allNodes.filter(node => node.kind === 'border').length === 3,
        'Regional map must contain three onward borders'
    );

    for (const node of allNodes) {
        assert(node.exits.length > 0, `Isolated regional node: ${node.id}`);

        for (const exitId of node.exits) {
            const other = nodes[exitId];

            assert(
                other && other.exits.includes(node.id),
                `Regional link is not reciprocal: ${node.id}/${exitId}`
            );

            assert(
                Math.abs(node.x - other.x) +
                Math.abs(node.y - other.y) === 1,
                `Invalid regional road geometry: ${node.id}/${exitId}`
            );
        }
    }

    return {
        nodes,
        topology,
        maskIndex,
        settlementMode
    };
}

/*
 * Existing maps are permanent campaign records. Never rebuild a map
 * merely because a newer layout generator is available.
 *
 * Preserve event schema version 2 for dungeon, quest, rumor and travel
 * compatibility. Layout revision tracks presentation independently.
 */
/*
 * Former Trail Sign locations now contain ordinary discoveries.
 * Preserve the historical outcome distribution without introducing
 * a second interaction or advancing campaign RNG during map creation.
 * The GM supplies environmental foreshadowing after the actual
 * discovery is known, never as a separate mechanical event.
 */
function incidentalDiscoveryFromRoll(value) {
    int(value, 'incidental discovery roll', 1);
    assert(value <= 10, 'Incidental discovery roll must be 1-10');

    if (value <= 3) return 'passing_vignette';
    if (value <= 6) return 'wild_encounter';
    if (value <= 8) return 'hidden_cache';
    if (value === 9) return 'social_opportunity';
    return 'point_of_interest';
}

function ensureRegionalMap(state, zone = state.zone) {
    const zoneRecord = state.world?.zones?.[zone];
    if (!zoneRecord) return false;
    ensureOnwardOptions(state, zone);
    const settlement = savedPrimarySettlement(state, zone);
    const existingMap = zoneRecord.regionMap;
    if (existingMap?.nodes && Object.keys(existingMap.nodes).length > 0) {
        return false;
    }

    const options = Array.isArray(zoneRecord.onwardOptions)
        ? zoneRecord.onwardOptions
        : [];

    assert(
        options.length === 3,
        'Regional generation requires three onward options'
    );

    const profile = zoneRecord.geography?.profile || 'valley';
    const seed = `${state.world.seed}:region-map-v3:${zone}`;

    const adventure = buildRegionalAdventure(
        state.world,
        zone
    );

    const {
        nodes,
        topology,
        maskIndex,
        settlementMode
    } = buildRegionalTopography({
        seed,
        zone,
        profile,
        settlement,
        options
    });

    state.places ||= {};

    for (const node of Object.values(nodes)) {
        const isSettlement = node.kind === 'settlement';

        state.places[node.id] ||= {
            id: node.id,
            label: node.label,
            zone,
            kind: isSettlement
                ? 'settlement'
                : node.kind === 'border'
                    ? 'region_border'
                    : 'region_wild',
            ...(isSettlement ? { settlementId: settlement.id } : {}),
            ...(node.terrainId ? { terrainId: node.terrainId } : {}),
            visited: Boolean(node.explored)
        };
    }

    // 5. Compute hop distances from town for spatial pacing.
    const dist = { [settlement.locationId]: 0 };
    const bfsQueue = [settlement.locationId];
    while (bfsQueue.length > 0) {
        const cur = bfsQueue.shift();
        for (const nextId of nodes[cur].exits) {
            if (dist[nextId] === undefined) {
                dist[nextId] = dist[cur] + 1;
                bfsQueue.push(nextId);
            }
        }
    }

    const allWildIds = Object.values(nodes)
        .filter(n => n.kind === 'wild')
        .map(n => n.id);
    const farWildIds = allWildIds.filter(id => (dist[id] ?? 0) >= 2);
    const knownPool = farWildIds.length > 0 ? farWildIds : allWildIds;
    const knownInstanceNodeId = knownPool.length > 0
        ? knownPool[worldHash(`${seed}:known-instance-node`) % knownPool.length]
        : null;

    // 6. Pre-seed the zone event deck onto remaining wild nodes (zero combat RNG).
    const seedableIds = allWildIds.filter(id => id !== knownInstanceNodeId);
    const deckRoll = (key, sides) =>
        worldSelectionHash(`${seed}:deck:${key}`) % sides;

    const hiddenCount = 2 + deckRoll('hidden', 2);
    const hiddenIds = new Set();
    const blockedFromHidden = new Set(knownInstanceNodeId ? [knownInstanceNodeId] : []);
    if (knownInstanceNodeId) {
        for (const adj of nodes[knownInstanceNodeId].exits) blockedFromHidden.add(adj);
    }

    for (let h = 0; h < hiddenCount; h++) {
        const preferred = seedableIds.filter(
            id => !hiddenIds.has(id) && (dist[id] ?? 0) >= 2 && !blockedFromHidden.has(id)
        );
        const fallback = seedableIds.filter(id => !hiddenIds.has(id));
        const pool = preferred.length > 0 ? preferred : fallback;
        if (pool.length === 0) break;

        const chosenId = pool[worldHash(`${seed}:hidden-node:${h}`) % pool.length];
        hiddenIds.add(chosenId);
        nodes[chosenId].seededEvent = 'hidden_instance';
        blockedFromHidden.add(chosenId);
        for (const adj of nodes[chosenId].exits) blockedFromHidden.add(adj);
    }

    const remainingIds = seedableIds.filter(id => !hiddenIds.has(id));
    const deck = [];
    const pushCount = (tag, count) => {
        for (let i = 0; i < count; i++) deck.push(tag);
    };

    pushCount('wild_encounter',    3 + deckRoll('wild', 2));
    pushCount('quest_hook',        1 + deckRoll('quest', 2));
    pushCount('hidden_cache',      2 + deckRoll('cache', 2));
    pushCount('point_of_interest', 2 + deckRoll('poi', 2));

    // Preserve the former 2-3 location investigation budget.
    const incidentalCount = 2 + deckRoll('sign', 2);

    for (let index = 0; index < incidentalCount; index++) {
        deck.push(incidentalDiscoveryFromRoll(
            1 + deckRoll(`incidental:${index}`, 10)
        ));
    }

    pushCount('social_opportunity', 2 + deckRoll('social', 2));

    /*
     * Outdoor Elites compensate for shorter climax formats.
     * Spend unused event capacity first. On event-dense maps,
     * upgrade an ordinary Wild encounter rather than erasing a
     * cache, landmark, social opportunity or quest.
     */
    assert(
        deck.length <= remainingIds.length,
        'Regional event deck exceeds available wilderness locations'
    );

    for (let index = 0; index < adventure.outdoorElites; index++) {
        if (deck.length < remainingIds.length) {
            deck.push('outdoor_elite');
        } else {
            const ordinaryIndex = deck.lastIndexOf('wild_encounter');

            assert(
                ordinaryIndex >= 0,
                'No ordinary encounter available for outdoor Elite placement'
            );

            deck[ordinaryIndex] = 'outdoor_elite';
        }
    }

    while (deck.length < remainingIds.length) {
        deck.push(
            deck.length % 2 === 0
                ? 'passing_vignette'
                : 'quiet_travel'
        );
    }

    for (let i = deck.length - 1; i > 0; i--) {
        const j = worldSelectionHash(
            `${seed}:deck-shuffle:${i}`
        ) % (i + 1);
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }

    remainingIds.forEach((id, idx) => {
        nodes[id].seededEvent = deck[idx];
    });

    /*
     * The reserved climax location is ordinary scenery until the
     * player accepts the climax. Exploring it early must never roll
     * an unrelated hidden instance or overwrite the reservation.
     */
    if (knownInstanceNodeId) {
        nodes[knownInstanceNodeId].seededEvent = 'passing_vignette';
    }

    const eliteCount = Object.values(nodes).filter(
        node => node.seededEvent === 'outdoor_elite'
    ).length;

    assert(
        eliteCount === adventure.outdoorElites,
        'Regional outdoor Elite budget does not match its adventure'
    );

    zoneRecord.regionMap = {
        version: 2,
        layoutRevision: REGION_LAYOUT_REVISION,
        topology,
        maskIndex,
        terrainProfile: profile,
        settlementMode,
        zone,
        hubId: settlement.locationId,
        knownInstanceNodeId,
        adventure,
        nodes
    };

    return true;
}

/*
 * Shortest safe path on a zone's regional overland map.
 * Intermediate nodes must already be explored; the destination itself
 * may be explored (fast retrace) or unexplored (frontier step).
 */
function findRegionPath(regionMap, fromNodeId, targetNodeId) {
    if (!regionMap?.nodes || !fromNodeId || !targetNodeId) return null;
    if (fromNodeId === targetNodeId) return null;

    const start = regionMap.nodes[fromNodeId];
    const goal = regionMap.nodes[targetNodeId];
    if (!start || !goal) return null;

    const queue = [[fromNodeId]];
    const seen = new Set([fromNodeId]);

    while (queue.length > 0) {
        const path = queue.shift();
        const currentId = path[path.length - 1];
        const current = regionMap.nodes[currentId];

        for (const nextId of current?.exits || []) {
            if (seen.has(nextId)) continue;
            const next = regionMap.nodes[nextId];
            if (!next) continue;

            seen.add(nextId);
            const nextPath = [...path, nextId];
            if (nextId === targetNodeId) return nextPath;

            if (next.explored) {
                queue.push(nextPath);
            }
        }
    }

    return null;
}

function pickRumorTargetNode(state, zone = state.zone) {
    const regionMap = state.world?.zones?.[zone]?.regionMap;
    if (!regionMap?.nodes) return null;

    const reservedDungeonId = reservedRegionalObjectiveId(
        state,
        zone
    );

    const busyRumors = new Set(
        Object.values(state.leads || {})
            .filter(lead => lead?.kind === 'rumor' && lead.status === 'known' && lead.targetType === 'place')
            .map(lead => lead.targetId)
    );

    // A pending rumor owns its destination before public disclosure.
    for (const contact of Object.values(
        state.socialOpportunities?.contacts || {}
    )) {
        if (contact?.pendingRumor?.placeId) {
            busyRumors.add(contact.pendingRumor.placeId);
        }
    }

    const eligible = Object.values(regionMap.nodes).filter(node =>
        node.kind === 'wild' &&
        node.id !== state.currentLocationId &&
        !node.instanceId &&
        node.id !== reservedDungeonId &&
        node.seededEvent !== 'dungeon_clue' &&
        !busyRumors.has(node.id)
    );

    const unexplored = eligible.filter(node => !node.explored);

    if (regionMap.version === 2) {
        /*
         * A rumor may reveal an existing point of interest or consume
         * a genuinely quiet tile. Never turn a seeded NPC encounter,
         * landmark, trail sign, combat encounter or future outdoor
         * Elite into a rumor dud.
         *
         * Existing quest destinations are also protected. A rumor
         * must not compete with an already established objective.
         */
        const questDestinations = new Set(
            [
                ...(state.quests?.offered || []),
                ...(state.quests?.accepted || [])
            ]
                .filter(q => ['offered', 'in_progress'].includes(q?.status))
                .map(q => q.destinationId)
                .filter(Boolean)
        );

        const available = unexplored.filter(node =>
            !node.seededConsumed &&
            !questDestinations.has(node.id)
        );

        const poiTags = new Set([
            'hidden_instance',
            'quest_hook',
            'hidden_cache'
        ]);
        const quietTags = new Set([
            'quiet_travel',
            'passing_vignette'
        ]);

        const seededPois = available.filter(
            node => poiTags.has(node.seededEvent)
        );
        const quietNodes = available.filter(
            node => quietTags.has(node.seededEvent)
        );

        if (!seededPois.length && !quietNodes.length) return null;

        const wantsPoi = roll(state, 4) <= 3;
        const pool = wantsPoi
            ? (seededPois.length ? seededPois : quietNodes)
            : (quietNodes.length ? quietNodes : seededPois);

        return pool[roll(state, pool.length) - 1];
    }

    const pool = unexplored.length > 0 ? unexplored : eligible;
    if (pool.length === 0) return null;

    return pool[roll(state, pool.length) - 1];
}

function dungeonCompassDirection(fromNode, toNode) {
    const dx = toNode.x - fromNode.x;
    const dy = toNode.y - fromNode.y;
    if (dx === 0 && dy === 0) return 'the settlement itself';
    const ns = dy < 0 ? 'north' : dy > 0 ? 'south' : '';
    const ew = dx > 0 ? 'east' : dx < 0 ? 'west' : '';
    if (!ns) return ew;
    if (!ew) return ns;
    return `${ns}${ew}`;
}

function pickDungeonEntranceNodeId(regionMap, zone, worldSeed) {
    const wilds = Object.values(regionMap.nodes).filter(
        node => node.kind === 'wild' && !node.instanceId
    );
    const far = wilds.filter(node => !node.explored);
    const pool = far.length > 0 ? far : wilds;
    if (pool.length === 0) return null;
    return pool[
        worldHash(`${worldSeed}:dungeon-entrance:${zone}`) % pool.length
    ].id;
}

/*
 * One dungeon per zone, created once the regional map exists. The plan
 * stores the structural contract (wings, guardian elites, boss unlock)
 * that pass 3 will materialize into rooms; the spine linkage flag is
 * recorded now so the MSQ merge (pass 4) can key off it.
 *
 * The entrance node is reserved by ensureRegionalMap's
 * knownInstanceNodeId logic: far from the settlement, excluded from the
 * seeded event deck, and hidden-instance seeds block its adjacency so
 * nothing else anchors there first.
 */
function buildDungeonPlan(state, zone, entranceNodeId) {
    const seed = `${state.world.seed}:dungeon-plan:${zone}`;
    const wingCount = 3 + (worldSelectionHash(`${seed}:wings`) % 2);
    const wingNumerals = ['I', 'II', 'III', 'IV'];
    const wings = [];
    for (let index = 0; index < wingCount; index++) {
        wings.push({
            id: `wing_${index + 1}`,
            label: `Sanctum ${wingNumerals[index]}`,
            guardian: 'elite_escort',
            status: 'sealed'
        });
    }

    return {
        id: `dungeon-z${zone}`,
        established: true,
        discovered: false,
        entranceNodeId,
        clueAnchors: [],
        wings,
        bossUnlock: 'wings_cleared',
        wingClearCount: 0,
        spineLinked:
            state.world?.zones?.[zone]?.spine?.established === true
    };
}

function ensureZoneDungeon(state, zone = state.zone) {
    const zoneRecord = state.world?.zones?.[zone];
    const regionMap = zoneRecord?.regionMap;
    if (!regionMap?.nodes || regionMap.version !== 2) return false;

    /*
     * New adventures have an MSQ-owned climax. Their location is
     * reserved by the regional generator and revealed on acceptance.
     * They never consume overland events to create dungeon clues.
     */
    if (regionalAdventure(state, zone)) return false;

    let changed = false;
    let dungeon = zoneRecord.dungeon;

    const entranceNode = dungeon
        ? regionMap.nodes[dungeon.entranceNodeId]
        : null;
    const expectedInstanceId = `instance-z${zone}-known`;
    const entranceStolen =
        Boolean(entranceNode?.instanceId) &&
        entranceNode.instanceId !== expectedInstanceId;

    if (
        !dungeon ||
        !entranceNode ||
        entranceNode.kind !== 'wild' ||
        entranceStolen
    ) {

        const reservedId =
            regionMap.knownInstanceNodeId &&
            regionMap.nodes[regionMap.knownInstanceNodeId]?.kind === 'wild' &&
            !regionMap.nodes[regionMap.knownInstanceNodeId].instanceId
                ? regionMap.knownInstanceNodeId
                : pickDungeonEntranceNodeId(
                    regionMap,
                    zone,
                    state.world.seed
                );

        if (!reservedId) return changed;

        dungeon = buildDungeonPlan(state, zone, reservedId);
        zoneRecord.dungeon = dungeon;
        changed = true;
    }

    // Drop clue anchors whose tile vanished or was repurposed.
    const anchors = (dungeon.clueAnchors || []).filter(entry => {
        const node = regionMap.nodes[entry.nodeId];
        return (
            node &&
            node.kind === 'wild' &&
            entry.nodeId !== dungeon.entranceNodeId
        );
    });
    if (anchors.length !== (dungeon.clueAnchors || []).length) {
        dungeon.clueAnchors = anchors;
        changed = true;
    }

    const desiredAnchors = dungeon.urgency === true ? 3 : 2;
    if (dungeon.discovered !== true && anchors.length < desiredAnchors) {
        const busy = new Set([
            dungeon.entranceNodeId,
            ...anchors.map(entry => entry.nodeId)
        ]);
        const protectedSeeds = new Set([
            'hidden_instance',
            'hidden_cache',
            'quest_hook'
        ]);
        const quietSeeds = new Set([null, 'quiet_travel', 'passing_vignette']);

        const allCandidates = Object.values(regionMap.nodes).filter(node =>
            node.kind === 'wild' &&
            !node.explored &&
            !busy.has(node.id) &&
            !node.instanceId &&
            !node.seededConsumed &&
            !protectedSeeds.has(node.seededEvent)
        );

        // Prefer overwriting quiet filler seeds; fall back to any
        // unprotected wild tile if the region is event-dense.
        let candidates = allCandidates.filter(node => quietSeeds.has(node.seededEvent));
        if (candidates.length === 0) candidates = allCandidates;

        while (anchors.length < desiredAnchors && candidates.length > 0) {
            const index =
                worldHash(
                    `${state.world.seed}:dungeon-clue:${zone}:${anchors.length}`
                ) % candidates.length;
            const node = candidates.splice(index, 1)[0];

            const template =
                DUNGEON_CLUE_TEMPLATES[
                    worldHash(
                        `${state.world.seed}:dungeon-clue-text:${zone}:${node.id}`
                    ) % DUNGEON_CLUE_TEMPLATES.length
                ];
            const direction = dungeonCompassDirection(
                node,
                regionMap.nodes[dungeon.entranceNodeId]
            );

            node.seededEvent = 'dungeon_clue';
            anchors.push({
                nodeId: node.id,
                register: template.register,
                guidance: template.guidance,
                entranceDirection: direction,
                delivered: false
            });
            changed = true;
        }
        dungeon.clueAnchors = anchors;
    }

    return changed;
}

/*
 * Create only the CURRENT zone's known instance. Its finite layout is
 * saved once; worldHash chooses its size without advancing combat RNG.
 * Existing instances are never regenerated or expanded by this helper.
 *
 * This is a linear small-site template, not a physical floor plan:
 * entrance, three or four guarded chambers, optionally one quiet
 * chamber, and an Elite chamber. A forward passage past a guarded room
 * requires that room's threat to be cleared. Backtracking does not.
 *
 * Enemy rosters are still locked on FIRST ENTRY to their room by
 * ensureInstanceRoomEncounter(), not at site creation. Do not describe
 * them as pre-rolled until that separate contract is implemented.
 */
function ensureKnownInstance(state) {
    state.instances ||= {};
    state.places ||= {};
    state.routeEdges ||= [];

    const zone = state.zone;
    const id = `instance-z${zone}-known`;
    const adventure = regionalAdventure(state, zone);
    const dungeon = state.world?.zones?.[zone]?.dungeon || null;

    /*
     * A new regional instance exists only for an accepted Stronghold
     * or Dungeon climax. Showdowns never receive a redundant dungeon.
     */
    if (adventure) {
        if (adventure.climaxMode === 'showdown') return false;

        if (
            adventure.climaxAccepted !== true ||
            dungeon?.established !== true ||
            dungeon.discovered !== true
        ) {
            return false;
        }
    }

    const dungeonRevealed =
        dungeon?.established === true && dungeon.discovered === true;
    const regionMap = state.world?.zones?.[zone]?.regionMap || null;
    const mapAnchorId =
        dungeonRevealed &&
        dungeon.entranceNodeId &&
        regionMap?.nodes?.[dungeon.entranceNodeId]
            ? dungeon.entranceNodeId
            : null;
    let changed = false;

    if (
        mapAnchorId &&
        state.instances[id] &&
        !regionMap.nodes[state.instances[id].entranceId] &&
        state.activeInstanceId !== id &&
        state.currentLocationId !== state.instances[id].entranceId
    ) {
        state.instances[id].entranceId = mapAnchorId;
        changed = true;
    }

    const entranceId = state.instances[id]?.entranceId || mapAnchorId || `${id}-entrance`;
    const anchor = savedPrimarySettlement(state, zone);
    const label = cosmeticStockName(
        state,
        'world:known_instance_name',
        `Regional site (${zoneDisplayName(state, zone)})`,
        zone
    );
 
    if (!state.instances[id]) {
        const coords = {};
        const exitsMap = {};
        const requiresMap = {};
        const rooms = {};

        const wings = dungeon?.established === true &&
            Array.isArray(dungeon.wings) && dungeon.wings.length > 0
            ? dungeon.wings
            : null;

        const chestObstacles = [
            'a warded lock or calibration clasp',
            'a flooded alcove or slick stone footing',
            'an active aether-vent guarding the niche',
            'a stubborn Imperial seal plate'
        ];

        const roomSpecs = {};

        if (
            wings &&
            dungeon?.format === 'stronghold'
        ) {
            /*
             * Compact eight-room Stronghold.
             * Two approaches, two Guardian Elites, one optional vault,
             * and a Boss Chamber behind both guardians.
             *
             * Reuse the regional room materialization below so encounters,
             * chests, revisits and rewards share the dungeon mechanics.
             */
            const seed =
                `${state.world.seed}:stronghold-v1:${zone}`;

            const flip =
                worldSelectionHash(`${seed}:flip`) % 2 === 0 ? 1 : -1;

            const transpose =
                worldSelectionHash(`${seed}:transpose`) % 2 === 0;

            const guardedSide =
                worldSelectionHash(`${seed}:guarded-chest`) % 2;

            const specs = [
                ['entrance',       0,  0, 'entrance', false],
                ['pack_1',        -1,  0, 'pack', false],
                ['pack_2',         1,  0, 'pack', false],
                ['wing_1_elite',  -1, -1, 'elite', guardedSide === 0],
                ['wing_2_elite',   1, -1, 'elite', guardedSide === 1],
                ['junction_1',     0, -1, 'junction', false],
                ['vault_1',       -2, -1, 'chest', true],
                ['boss_chamber',   0, -2, 'boss', true]
            ];

            for (const [roomId, rawX, rawY, role, hasChest] of specs) {
                const x = rawX * flip;
                const y = rawY;

                coords[roomId] = transpose
                    ? { x: y, y: x }
                    : { x, y };

                exitsMap[roomId] = [];
                requiresMap[roomId] = [];

                roomSpecs[roomId] = {
                    role,
                    hasChest
                };
            }

            const link = (first, second) => {
                exitsMap[first].push(second);
                exitsMap[second].push(first);
            };

            link('entrance', 'pack_1');
            link('entrance', 'pack_2');

            link('pack_1', 'wing_1_elite');
            link('pack_2', 'wing_2_elite');

            link('wing_1_elite', 'junction_1');
            link('wing_2_elite', 'junction_1');

            link('wing_1_elite', 'vault_1');
            link('junction_1', 'boss_chamber');

            requiresMap.wing_1_elite = ['pack_1'];
            requiresMap.wing_2_elite = ['pack_2'];

            requiresMap.vault_1 = ['wing_1_elite'];

            requiresMap.boss_chamber = [
                'wing_1_elite',
                'wing_2_elite'
            ];

        } else if (wings) {
            /*
             * Sprawling ARPG labyrinth (12-15 rooms, orthogonal zero-crossing grid,
             * deterministic via worldHash only):
             * - Entrance at (0,0) with 2-3 arms.
             * - Boss Chamber at maximum distance on a 1-exit leaf, sealed behind all Elites.
             * - 1-2 orthogonal cross-link loops for real exploration flow.
             * - 3-4 Elite+Escort rooms (1-2 guarding a Vault Chest in the same room).
             * - 2-3 Normal Packs on corridor approaches.
             * - Every 1-exit dead end holds an Elite, Vault Chest, or Boss (zero empty dead ends).
             * - Quiet rooms exist strictly as multi-exit navigation junctions.
             */
            // This block generates new physical dungeon layouts only.
            // Keep persistent identity hashing outside this block unchanged.
            const worldHash = worldSelectionHash;
            const seed = `${state.world.seed}:dungeon-maze-v2:${zone}`;
            const targetRooms = 12 + (worldHash(`${seed}:size`) % 4);
            const bounds = 4;
            const ortho = [
                { dx: 0, dy: -1 },
                { dx: 1, dy: 0 },
                { dx: 0, dy: 1 },
                { dx: -1, dy: 0 }
            ];

            const graphNodes = [{ key: 'n0', x: 0, y: 0, exits: [] }];
            const byKey = { n0: graphNodes[0] };
            const usedCoords = new Set(['0,0']);
            const coordKey = (x, y) => `${x},${y}`;

            const linkKeys = (aKey, bKey) => {
                if (!byKey[aKey].exits.includes(bKey)) byKey[aKey].exits.push(bKey);
                if (!byKey[bKey].exits.includes(aKey)) byKey[bKey].exits.push(aKey);
            };

            const addGraphNode = (x, y, parentKey) => {
                const key = `n${graphNodes.length}`;
                const node = { key, x, y, exits: [] };
                graphNodes.push(node);
                byKey[key] = node;
                usedCoords.add(coordKey(x, y));
                linkKeys(parentKey, key);
                return node;
            };

            const shuffledOrtho = salt => {
                const dirs = [...ortho];
                for (let i = dirs.length - 1; i > 0; i--) {
                    const j = worldHash(`${seed}:${salt}:${i}`) % (i + 1);
                    [dirs[i], dirs[j]] = [dirs[j], dirs[i]];
                }
                return dirs;
            };

            // Sprout 2-3 initial arms from the entrance.
            const initialArms = 2 + (worldHash(`${seed}:arms`) % 2);
            const armDirs = shuffledOrtho('arm-dirs').slice(0, initialArms);
            for (const dir of armDirs) {
                addGraphNode(dir.dx, dir.dy, 'n0');
            }

            // Grow an irregular branching tree to targetRooms.
            for (let attempt = 0; attempt < 240 && graphNodes.length < targetRooms; attempt++) {
                const nonRoot = graphNodes.filter(n => n.key !== 'n0' && n.exits.length <= 2);
                const tips = nonRoot.filter(n => n.exits.length === 1);
                const forks = nonRoot.filter(n => n.exits.length === 2);
                const wantTip = (worldHash(`${seed}:tip-bias:${attempt}`) % 100) < 65;

                const pool = wantTip && tips.length > 0
                    ? tips
                    : !wantTip && forks.length > 0
                        ? forks
                        : nonRoot.length > 0
                            ? nonRoot
                            : graphNodes.filter(n => n.exits.length <= 3);
                if (pool.length === 0) break;

                const parent = pool[worldHash(`${seed}:parent:${attempt}`) % pool.length];
                for (const dir of shuffledOrtho(`grow:${attempt}`)) {
                    const nx = parent.x + dir.dx;
                    const ny = parent.y + dir.dy;
                    if (
                        Math.abs(nx) <= bounds &&
                        Math.abs(ny) <= bounds &&
                        !usedCoords.has(coordKey(nx, ny))
                    ) {
                        addGraphNode(nx, ny, parent.key);
                        break;
                    }
                }
            }

            const computeDistances = () => {
                const dist = { n0: 0 };
                const queue = ['n0'];
                while (queue.length > 0) {
                    const cur = queue.shift();
                    for (const next of byKey[cur].exits) {
                        if (dist[next] === undefined) {
                            dist[next] = dist[cur] + 1;
                            queue.push(next);
                        }
                    }
                }
                return dist;
            };

            // Pick the furthest 1-exit leaf as the Boss Chamber so nothing can sit behind it.
            let dist = computeDistances();
            const initialLeaves = graphNodes
                .filter(n => n.key !== 'n0' && n.exits.length === 1)
                .sort((a, b) =>
                    (dist[b.key] - dist[a.key]) ||
                    (worldHash(`${seed}:boss:${a.key}`) - worldHash(`${seed}:boss:${b.key}`))
                );
            const bossKey = (initialLeaves[0] || graphNodes.at(-1)).key;

            // Add 1-2 orthogonal cross-link loops while preserving >= 3 non-boss dead ends.
            const maxLoops = 1 + (worldHash(`${seed}:loops`) % 2);
            let loopsAdded = 0;
            const loopCandidates = [];
            for (let i = 0; i < graphNodes.length; i++) {
                for (let j = i + 1; j < graphNodes.length; j++) {
                    const a = graphNodes[i];
                    const b = graphNodes[j];
                    if (a.key === 'n0' || b.key === 'n0' || a.key === bossKey || b.key === bossKey) {
                        continue;
                    }
                    if (
                        Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1 &&
                        !a.exits.includes(b.key) &&
                        a.exits.length <= 2 &&
                        b.exits.length <= 2
                    ) {
                        loopCandidates.push([a.key, b.key]);
                    }
                }
            }
            for (
                let attempt = 0;
                loopCandidates.length > 0 && loopsAdded < maxLoops;
                attempt++
            ) {
                const idx = worldHash(`${seed}:loop-pick:${attempt}`) % loopCandidates.length;
                const [aKey, bKey] = loopCandidates.splice(idx, 1)[0];
                const leafDrop =
                    (byKey[aKey].exits.length === 1 ? 1 : 0) +
                    (byKey[bKey].exits.length === 1 ? 1 : 0);
                const currentLeaves = graphNodes.filter(
                    n => n.key !== 'n0' && n.key !== bossKey && n.exits.length === 1
                ).length;
                if (currentLeaves - leafDrop < 3) continue;
                linkKeys(aKey, bKey);
                loopsAdded++;
            }

            dist = computeDistances();
            const otherNodes = graphNodes.filter(n => n.key !== 'n0' && n.key !== bossKey);
            const sortDeepest = (list, salt) => [...list].sort((a, b) =>
                (dist[b.key] - dist[a.key]) ||
                (worldHash(`${seed}:${salt}:${a.key}`) - worldHash(`${seed}:${salt}:${b.key}`))
            );

            const deadEnds = sortDeepest(
                otherNodes.filter(n => n.exits.length === 1),
                'dead-end'
            );
            const interior = sortDeepest(
                otherNodes.filter(n => n.exits.length >= 2),
                'interior'
            );

            const eliteTarget = Math.min(wings.length, Math.max(1, otherNodes.length - 2));
            const pureChestTarget = 2 + (worldHash(`${seed}:chests`) % 2); // 2-3
            const packTarget = 2 + (worldHash(`${seed}:packs`) % 2); // 2-3

            const roleByKey = { n0: 'entrance', [bossKey]: 'boss' };
            const chestKeys = new Set([bossKey]);
            const eliteKeys = [];

            const isAdjacentToAny = (key, groupKeys) =>
                byKey[key].exits.some(adj => groupKeys.includes(adj));

            // 1. Place Elites into deep dead ends first, keeping room for Vault Chests.
            const eliteDeadEndCap = Math.min(
                eliteTarget,
                Math.max(1, deadEnds.length - 2)
            );
            for (const node of deadEnds) {
                if (eliteKeys.length >= eliteDeadEndCap) break;
                if (isAdjacentToAny(node.key, eliteKeys)) continue;
                roleByKey[node.key] = 'elite';
                eliteKeys.push(node.key);
            }
            for (const node of deadEnds) {
                if (eliteKeys.length >= eliteDeadEndCap) break;
                if (roleByKey[node.key]) continue;
                roleByKey[node.key] = 'elite';
                eliteKeys.push(node.key);
            }

            // 2. Every remaining dead end gets a Vault Chest (or Elite/Pack+Chest if overflowing).
            let pureChestsPlaced = 0;
            for (const node of deadEnds) {
                if (roleByKey[node.key]) continue;
                if (pureChestsPlaced < pureChestTarget) {
                    roleByKey[node.key] = 'chest';
                    chestKeys.add(node.key);
                    pureChestsPlaced++;
                } else if (eliteKeys.length < eliteTarget) {
                    roleByKey[node.key] = 'elite';
                    eliteKeys.push(node.key);
                } else {
                    roleByKey[node.key] = 'pack';
                    chestKeys.add(node.key);
                }
            }

            // 3. Fill any remaining Elites onto deep interior nodes (prefer non-adjacent & dist >= 2).
            const interiorForElites = [
                ...interior.filter(n => !roleByKey[n.key] && dist[n.key] >= 2 && !isAdjacentToAny(n.key, eliteKeys)),
                ...interior.filter(n => !roleByKey[n.key] && dist[n.key] >= 2),
                ...interior.filter(n => !roleByKey[n.key])
            ];
            for (const node of interiorForElites) {
                if (eliteKeys.length >= eliteTarget) break;
                if (roleByKey[node.key]) continue;
                roleByKey[node.key] = 'elite';
                eliteKeys.push(node.key);
            }

            // 4. Add 1-2 Vault Chests guarded directly inside Elite rooms.
            const guardedChestCount = Math.min(
                eliteKeys.length,
                1 + (worldHash(`${seed}:guarded-chests`) % 2)
            );
            for (let g = 0; g < guardedChestCount; g++) {
                chestKeys.add(eliteKeys[g]);
            }

            // 5. Place 2-3 Normal Packs on remaining interior corridors.
            const packKeys = [];
            const interiorFree = interior.filter(n => !roleByKey[n.key]);
            const packCandidates = [
                ...interiorFree.filter(n => dist[n.key] >= 1 && !isAdjacentToAny(n.key, packKeys)),
                ...interiorFree
            ];
            for (const node of packCandidates) {
                if (packKeys.length >= packTarget) break;
                if (roleByKey[node.key]) continue;
                if (isAdjacentToAny(node.key, packKeys) && interiorFree.length > packTarget + 1) continue;
                roleByKey[node.key] = 'pack';
                packKeys.push(node.key);
            }
            for (const node of interiorFree) {
                if (packKeys.length >= packTarget) break;
                if (roleByKey[node.key]) continue;
                roleByKey[node.key] = 'pack';
                packKeys.push(node.key);
            }

            // 6. All remaining interior rooms are quiet multi-exit junctions.
            for (const node of otherNodes) {
                roleByKey[node.key] ||= 'junction';
            }

            // Map graph keys to stable room IDs.
            const idMap = { n0: 'entrance', [bossKey]: 'boss_chamber' };
            eliteKeys.forEach((key, idx) => { idMap[key] = `wing_${idx + 1}_elite`; });
            let packSeq = 1;
            let vaultSeq = 1;
            let junctionSeq = 1;
            for (const node of otherNodes) {
                if (idMap[node.key]) continue;
                const role = roleByKey[node.key];
                if (role === 'pack') idMap[node.key] = `pack_${packSeq++}`;
                else if (role === 'chest') idMap[node.key] = `vault_${vaultSeq++}`;
                else idMap[node.key] = `junction_${junctionSeq++}`;
            }

            const eliteRoomIds = eliteKeys.map(key => idMap[key]);
            for (const node of graphNodes) {
                const roomId = idMap[node.key];
                coords[roomId] = { x: node.x, y: node.y };
                exitsMap[roomId] = node.exits.map(adj => idMap[adj]);
                requiresMap[roomId] = roomId === 'boss_chamber' ? [...eliteRoomIds] : [];
                roomSpecs[roomId] = {
                    role: roleByKey[node.key],
                    hasChest: chestKeys.has(node.key)
                };
            }

            // Keep dungeon.wings length synchronized with the actual Elite count.
            if (dungeon && Array.isArray(dungeon.wings) && dungeon.wings.length !== eliteRoomIds.length) {
                dungeon.wings = eliteRoomIds.map((_, idx) => ({
                    id: `wing_${idx + 1}`,
                    label: `Sanctum ${idx + 1}`,
                    guardian: 'elite_escort',
                    status: 'sealed'
                }));
            }
        } else {
            // Minimal fallback if the dungeon plan is unexpectedly absent.
            coords.entrance = { x: 0, y: 0 };
            coords.inner_chamber = { x: 0, y: 1 };
            exitsMap.entrance = ['inner_chamber'];
            exitsMap.inner_chamber = ['entrance'];
            requiresMap.entrance = [];
            requiresMap.inner_chamber = [];
            roomSpecs.entrance = { role: 'entrance', hasChest: false };
            roomSpecs.inner_chamber = { role: 'elite', hasChest: false };
        }

        for (const roomId of Object.keys(coords)) {
            const spec = roomSpecs[roomId] || { role: 'junction', hasChest: false };
            const isBoss = spec.role === 'boss';
            const isElite = spec.role === 'elite';
            const isPack = spec.role === 'pack';
            const hasChest = spec.hasChest === true;

            const composition = isPack
                ? instancePackComposition(state, zone, roomId)
                : null;

            const tactic = isPack
                ? chooseInstancePackTactic(state, zone, composition, roomId)
                : null;

            const chestObstacle =
                hasChest &&
                !isBoss &&
                !isElite &&
                worldHash(`${state.world.seed}:dungeon-chest-obs:${zone}:${roomId}`) % 2 === 0
                    ? chestObstacles[
                        worldHash(`${state.world.seed}:dungeon-chest-obs-pick:${zone}:${roomId}`) %
                        chestObstacles.length
                    ]
                    : null;

            rooms[roomId] = {
                id: roomId,
                label:
                    roomId === 'entrance'
                        ? 'Entrance'
                        : isBoss
                            ? 'Boss Chamber'
                            : 'Chamber',
                x: coords[roomId].x,
                y: coords[roomId].y,
                exits: exitsMap[roomId],
                requiresCleared: requiresMap[roomId],
                ...(isBoss ? { requiresClimaxBinding: true } : {}),
                visited: false,
                ...(isBoss || isElite || isPack
                    ? {
                        threat: isBoss
                            ? { type: 'boss' }
                            : isElite
                                ? { type: 'elite_escort' }
                                : {
                                    type: 'normal_pack',
                                    bracket: 'mid',
                                    composition,
                                    tactic
                                },
                        threatStatus: 'unresolved',
                        encounterId: null,
                        encounterBlueprint: null
                    }
                    : { threatStatus: 'none' }),
                ...(hasChest
                    ? {
                        chest: {
                            id: isBoss ? `${id}-boss-chest` : `${id}-${roomId}`,
                            opened: false,
                            obstacle: chestObstacle,
                            loot: null
                        }
                    }
                    : {})
            };
        }


        const archetypeId = worldChoice(
            state.world,
            `known-instance-archetype:${zone}`,
            Object.keys(INSTANCE_ARCHETYPES)
        );

        state.instances[id] = {
            id,
            zone,
            archetypeId,
            label,
            entranceId,
            size: dungeon?.format === 'stronghold'
                ? 'stronghold'
                : wings
                    ? 'dungeon'
                    : 'small',
            ...(adventure
                ? {
                    kind: 'regional_climax',
                    climaxMode: adventure.climaxMode
                }
                : {}),
            roomCount: Object.keys(rooms).length,
            status: 'open',
            currentRoomId: null,
            bossBoundQuestId: null,
            rooms
        };

        changed = true;
    }

    if (mapAnchorId) {
        if (!state.places[entranceId]) {
            state.places[entranceId] = {
                id: entranceId,
                label,
                zone,
                kind: 'instance_entrance',
                instanceId: id,
                visited: false
            };
            changed = true;
        } else if (state.places[entranceId].instanceId !== id) {
            state.places[entranceId].instanceId = id;
            state.places[entranceId].label = label;
            changed = true;
        }

        if (regionMap.nodes[mapAnchorId].instanceId !== id) {
            regionMap.nodes[mapAnchorId].instanceId = id;
            changed = true;
        }
    }

    return changed;
}

/*
 * Unified branching delve builder used by both Hidden Delves and Site
 * Contract Delves. Every delve is pure action: always culminates in an
 * Elite (or quest showdown), never spawns empty scenic/lore dead-ends,
 * and places chests strictly as optional side-branch rewards across
 * four mirrored topologies with anti-repeat selection.
 */
function buildBranchingDelveRooms(
    state,
    zone,
    id,
    { showdownThreat = { type: 'elite' } } = {}
) {
    const topologies = [
        'forked_hub',
        'converging_diamond',
        'vanguard_split',
        'cross_linked_wings'
    ];
    const pool = topologies.filter(t => t !== state.lastDelveTopology);
    const topology = (pool.length > 0 ? pool : topologies)[
        roll(state, (pool.length > 0 ? pool : topologies).length) - 1
    ];
    state.lastDelveTopology = topology;

    const flip = roll(state, 2) === 1 ? 1 : -1;
    const chestObstacles = [
        'a warded lock or calibration clasp',
        'a flooded alcove or slick stone footing',
        'an active aether-vent guarding the niche',
        'a stubborn Imperial seal plate'
    ];
    const pickObstacle = guaranteed =>
        guaranteed || roll(state, 5) <= 2
            ? chestObstacles[roll(state, chestObstacles.length) - 1]
            : null;

    const makePackThreat = roomId => {
        const composition = instancePackComposition(state, zone, `${id}:${roomId}`);
        const tactic = chooseInstancePackTactic(state, zone, composition, `${id}:${roomId}`);
        return {
            type: 'normal_pack',
            bracket: 'mid',
            composition,
            tactic
        };
    };

    const makeRoom = ({
        roomId,
        label,
        x,
        y,
        exits,
        requiresCleared = [],
        requiresAnyCleared = [],
        pack = false,
        showdown = false,
        chest = false,
        guaranteedObstacle = false
    }) => ({
        id: roomId,
        label,
        x,
        y,
        exits,
        requiresCleared,
        ...(requiresAnyCleared.length > 0 ? { requiresAnyCleared } : {}),
        visited: false,
        ...(pack || showdown
            ? {
                threat: showdown ? clone(showdownThreat) : makePackThreat(roomId),
                threatStatus: 'unresolved',
                encounterId: null,
                encounterBlueprint: null
            }
            : { threatStatus: 'none' }),
        ...(chest
            ? {
                chest: {
                    id: `${id}-vault-chest`,
                    opened: false,
                    obstacle: pickObstacle(guaranteedObstacle),
                    loot: null
                }
            }
            : {})
    });

    const rooms = {};
    const add = spec => {
        rooms[spec.roomId] = makeRoom(spec);
    };

    if (topology === 'forked_hub') {
        const guardedVault = roll(state, 2) === 1;
        add({
            roomId: 'entrance',
            label: 'Entrance',
            x: 0,
            y: 0,
            exits: ['chamber_1', guardedVault ? 'chamber_2' : 'vault_chamber']
        });
        add({
            roomId: 'chamber_1',
            label: 'Main Approach',
            x: -1 * flip,
            y: 1,
            exits: ['entrance', 'inner_chamber'],
            pack: true
        });
        add({
            roomId: 'inner_chamber',
            label: 'Inner Sanctum',
            x: -1 * flip,
            y: 2,
            exits: ['chamber_1'],
            requiresCleared: ['chamber_1'],
            showdown: true
        });
        if (guardedVault) {
            add({
                roomId: 'chamber_2',
                label: 'Side Wing',
                x: 1 * flip,
                y: 1,
                exits: ['entrance', 'vault_chamber'],
                pack: true
            });
            add({
                roomId: 'vault_chamber',
                label: 'Vault Chamber',
                x: 1 * flip,
                y: 2,
                exits: ['chamber_2'],
                requiresCleared: ['chamber_2'],
                chest: true
            });
        } else {
            add({
                roomId: 'vault_chamber',
                label: 'Vault Alcove',
                x: 1 * flip,
                y: 1,
                exits: ['entrance'],
                chest: true,
                guaranteedObstacle: true
            });
        }
    } else if (topology === 'converging_diamond') {
        add({
            roomId: 'entrance',
            label: 'Entrance',
            x: 0,
            y: 0,
            exits: ['chamber_1', 'chamber_2']
        });
        add({
            roomId: 'chamber_1',
            label: 'Direct Wing',
            x: -1 * flip,
            y: 1,
            exits: ['entrance', 'inner_chamber'],
            pack: true
        });
        add({
            roomId: 'chamber_2',
            label: 'Vault Wing',
            x: 1 * flip,
            y: 1,
            exits: ['entrance', 'inner_chamber', 'vault_chamber'],
            pack: true
        });
        add({
            roomId: 'vault_chamber',
            label: 'Side Vault',
            x: 2 * flip,
            y: 1,
            exits: ['chamber_2'],
            requiresCleared: ['chamber_2'],
            chest: true
        });
        add({
            roomId: 'inner_chamber',
            label: 'Inner Sanctum',
            x: 0,
            y: 2,
            exits: ['chamber_1', 'chamber_2'],
            requiresAnyCleared: ['chamber_1', 'chamber_2'],
            showdown: true
        });
    } else if (topology === 'vanguard_split') {
        const deepSanctum = roll(state, 2) === 1;
        add({
            roomId: 'entrance',
            label: 'Entrance',
            x: 0,
            y: 0,
            exits: ['chamber_1']
        });
        add({
            roomId: 'chamber_1',
            label: 'Outer Hall',
            x: 0,
            y: 1,
            exits: ['entrance', deepSanctum ? 'chamber_2' : 'inner_chamber', 'vault_chamber'],
            pack: true
        });
        if (deepSanctum) {
            add({
                roomId: 'chamber_2',
                label: 'Inner Approach',
                x: -1 * flip,
                y: 2,
                exits: ['chamber_1', 'inner_chamber'],
                requiresCleared: ['chamber_1'],
                pack: true
            });
            add({
                roomId: 'inner_chamber',
                label: 'Inner Sanctum',
                x: -1 * flip,
                y: 3,
                exits: ['chamber_2'],
                requiresCleared: ['chamber_2'],
                showdown: true
            });
        } else {
            add({
                roomId: 'inner_chamber',
                label: 'Inner Sanctum',
                x: -1 * flip,
                y: 2,
                exits: ['chamber_1'],
                requiresCleared: ['chamber_1'],
                showdown: true
            });
        }
        add({
            roomId: 'vault_chamber',
            label: 'Vault Chamber',
            x: 1 * flip,
            y: 2,
            exits: ['chamber_1'],
            requiresCleared: ['chamber_1'],
            chest: true
        });
    } else {
        // cross_linked_wings
        add({
            roomId: 'entrance',
            label: 'Entrance',
            x: 0,
            y: 0,
            exits: ['chamber_1', 'chamber_2']
        });
        add({
            roomId: 'chamber_1',
            label: 'Sanctum Wing',
            x: -1 * flip,
            y: 1,
            exits: ['entrance', 'chamber_2', 'inner_chamber'],
            pack: true
        });
        add({
            roomId: 'chamber_2',
            label: 'Vault Wing',
            x: 1 * flip,
            y: 1,
            exits: ['entrance', 'chamber_1', 'vault_chamber'],
            pack: true
        });
        add({
            roomId: 'inner_chamber',
            label: 'Inner Sanctum',
            x: -1 * flip,
            y: 2,
            exits: ['chamber_1'],
            requiresCleared: ['chamber_1'],
            showdown: true
        });
        add({
            roomId: 'vault_chamber',
            label: 'Vault Chamber',
            x: 1 * flip,
            y: 2,
            exits: ['chamber_2'],
            requiresCleared: ['chamber_2'],
            chest: true
        });
    }

    return { topology, rooms };
}

/*
 * One-time hidden delves discovered across the regional map or rumors.
 * Uses the unified branching delve generator: always culminates in an
 * Elite, with a bonus chest tucked down a side branch.
 */
function createHiddenInstance(state, zone, stepId, { anchorNodeId = null } = {}) {
    state.instances ||= {};
    state.places ||= {};
    state.routeEdges ||= [];

    const id = `instance-z${zone}-hidden-${stepId}`;
    const regionMap = state.world?.zones?.[zone]?.regionMap || null;
    let mapNode = anchorNodeId && regionMap?.nodes?.[anchorNodeId]
        ? regionMap.nodes[anchorNodeId]
        : null;
    if (!mapNode && regionMap?.nodes) {
        const reservedDungeonId = reservedRegionalObjectiveId(
            state,
            zone
        );

        const reservedQuestIds = new Set(
            [
                ...(state.quests?.offered || []),
                ...(state.quests?.accepted || [])
            ]
                .map(quest => quest?.destinationId)
                .filter(Boolean)
        );

        const reservedRumorIds = new Set(
            Object.values(state.leads || {})
                .filter(lead =>
                    lead?.kind === 'rumor' &&
                    lead.status === 'known'
                )
                .map(lead => lead.targetId)
        );

        /*
         * Unannounced settlement rumors have already reserved their
         * destinations even though they are not public leads yet.
         */
        for (const contact of Object.values(
            state.socialOpportunities?.contacts || {}
        )) {
            if (contact?.pendingRumor?.placeId) {
                reservedRumorIds.add(contact.pendingRumor.placeId);
            }
        }

        const quietSeeds = new Set([
            null,
            undefined,
            'quiet_travel',
            'passing_vignette'
        ]);

        /*
         * Incidental journey discoveries must never replace a planned
         * landmark, social opportunity, trail sign or combat encounter.
         * Use quiet ground first, then spent locations. If neither is
         * available, retain the existing off-map entrance fallback.
         */
        const wildPool = Object.values(regionMap.nodes).filter(
            node =>
                node.kind === 'wild' &&
                !node.instanceId &&
                node.id !== reservedDungeonId &&
                !reservedQuestIds.has(node.id) &&
                !reservedRumorIds.has(node.id) &&
                !node.outdoorElite &&
                (
                    quietSeeds.has(node.seededEvent) ||
                    (node.explored && node.seededConsumed && !node.featureNote)
                )
        );

        const preferred = wildPool.filter(node => !node.explored);
        const candidates = preferred.length > 0 ? preferred : wildPool;
        if (candidates.length > 0) {
            mapNode = candidates[roll(state, candidates.length) - 1];
        }
    }

    const entranceId = mapNode ? mapNode.id : `${id}-entrance`;
    const anchor = savedPrimarySettlement(state, zone);
    const label = `Hidden site, Zone ${zone}`;
    if (state.instances[id]) {
        return state.instances[id];
    }

    const { topology, rooms } = buildBranchingDelveRooms(state, zone, id, {
        showdownThreat: { type: 'elite' }
    });

    const knownArchetypeId = state.instances[`instance-z${zone}-known`]?.archetypeId || null;
    const allArchetypeIds = Object.keys(INSTANCE_ARCHETYPES);
    const nonRepeating = allArchetypeIds.filter(entry => entry !== knownArchetypeId);
    const archetypePool = nonRepeating.length > 0 ? nonRepeating : allArchetypeIds;
    const archetypeId = archetypePool[roll(state, archetypePool.length) - 1];

    const instance = {
        id,
        zone,
        kind: 'hidden',
        archetypeId,
        topology,
        ending: 'elite',
        label,
        entranceId,
        size: 'branching',
        roomCount: Object.keys(rooms).length,
        status: 'open',
        currentRoomId: null,
        discoveredAtStep: stepId,
        rooms
    };

    state.instances[id] = instance;

    if (mapNode) {
        mapNode.instanceId = id;
        mapNode.featureNote = 'Hidden Site';
        state.places[entranceId] = {
            ...(state.places[entranceId] || {}),
            id: entranceId,
            label,
            zone,
            kind: 'instance_entrance',
            instanceId: id,
            visited: Boolean(anchorNodeId || mapNode.explored)
        };
    } else {

        state.places[entranceId] = {
            id: entranceId,
            label,
            zone,
            kind: 'instance_entrance',
            instanceId: id,
            visited: false
        };

        state.routeEdges.push({
            fromId: anchor.locationId,
            toId: entranceId,
            length: 2,
            kind: 'hidden_instance_access',
            fromZone: zone,
            toZone: zone
        });
    }

    return instance;
}

function savedZoneRecord(state, zone = state.zone) {
    const record = state.world?.zones?.[zone];
    assert(record, `Zone ${zone} has no saved world record`);
    return record;
}

function savedPrimarySettlement(state, zone = state.zone) {
    const zoneRecord = savedZoneRecord(state, zone);
    const settlement = state.world.settlements[zoneRecord.primarySettlementId];
    assert(settlement, `Zone ${zone} has no primary settlement`);
    return settlement;
}

function hasLiveEncounter(state) {
    return ['active', 'spotted'].includes(state?.encounter?.status);
}

function currentZoneSettlement(state) {
    return Object.values(state?.world?.settlements || {}).find(
        entry => entry.locationId === state.currentLocationId && entry.zone === state.zone
    ) || null;
}

function freeZoneSettlement(state) {
    if (!state || state.currentJourney || state.activeInstanceId || hasLiveEncounter(state)) {
        return null;
    }
    return currentZoneSettlement(state);
}

function questIssuerSettlement(state, test = {}) {
    const requestedId =
        test.settlementId ||
        test.originSettlementId ||
        null;

    if (requestedId) {
        const requested =
            Object.values(state.world?.settlements || {})
                .find(settlement => settlement.id === requestedId);

        assert(
            requested,
            `Unknown quest settlement: ${requestedId}`
        );

        return requested;
    }

    const currentLocation =
        state.currentLocationId &&
        Object.values(state.world?.settlements || {})
            .find(settlement =>
                settlement.locationId === state.currentLocationId
            );

    if (currentLocation) {
        return currentLocation;
    }

    return savedPrimarySettlement(state, state.zone);
}

/* Reporting must never change campaign state or prevent a later retry. */
const aethermoorReportedErrors = new WeakMap();

function reportAethermoorError(error, context, eventKey = null) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[Aethermoor] ${context}: ${message}`, error);

    const metadata = getContext().chatMetadata;
    if (metadata && typeof metadata === 'object') {
        let reported = aethermoorReportedErrors.get(metadata);
        if (!reported) {
            reported = new Set();
            aethermoorReportedErrors.set(metadata, reported);
        }

        const key = eventKey ||
            `${context}:${metadata.aethermoorV2?.revision ?? 'none'}:${message}`;

        if (reported.has(key)) return;
        reported.add(key);

        if (reported.size > 100) {
            reported.delete(reported.values().next().value);
        }

        // Errors are retained independently of the optional narration
        // recorder. Saving uses the same queue as mechanics, so an error
        // record cannot overwrite an in-flight campaign save.
        const entry = {
            time: new Date().toISOString(),
            context,
            message,
            revision: metadata.aethermoorV2?.revision ?? null,
            key
        };

        void saveNarrationDebugChange(metadata, debug => {
            debug.errors ||= [];

            if (!debug.errors.some(saved => saved.key === key)) {
                debug.errors.push(entry);
            }
        }).catch(saveError => {
            // Do not call reportAethermoorError here: that would retry
            // the failed diagnostic save indefinitely.
            console.error(
                '[Aethermoor] Could not save error record',
                saveError
            );
        });
    }

    globalThis.toastr?.error(
        `${context}: ${message.slice(0, 300)}`,
        'Aethermoor'
    );
}

function validate(state) {
    assert(state && typeof state === 'object', 'State object is required');
    assert(ZONES[state.zone], `Unknown zone: ${state.zone}`);
    assert(state.crew && state.encounter, 'Need crew and encounter');

    const c = state.crew;
    const encounter = state.encounter;

    assert(c.qtik && typeof c.qtik === 'object', "Q'tik state is required");
    assert(c.tansy && typeof c.tansy === 'object', "Tansy state is required");
    assert(c.weasels && typeof c.weasels === 'object', 'Weasel state is required');
    assert(c.gear && typeof c.gear === 'object', 'Crew gear state is required');
    assert(c.gear.tansy && typeof c.gear.tansy === 'object', "Tansy's gear container is required");
    assert(c.gear.qtik && typeof c.gear.qtik === 'object', "Q'tik's gear container is required");

    const d = derived(c);
    int(c.xp, 'crew.xp');
    int(c.purse, 'crew.purse');
    int(c.qtik.hp, 'qtik.hp');
    int(c.tansy.hp, 'tansy.hp');
    assert(c.qtik.hp <= d.qtikMaxHp, "Q'tik HP exceeds derived maximum");
    assert(c.tansy.hp <= d.tansyMaxHp, 'Tansy HP exceeds derived maximum');

    state.inventory ||= {};
    normalizeConsumableInventory(state.inventory);
    normalizeEncounterPotionUses(encounter);

    assert(typeof encounter.id === 'string' && encounter.id.length > 0, 'Encounter needs a non-empty ID');
    assert(['spotted', 'active', 'cleared', 'fled', 'dead'].includes(encounter.status), `Unsupported encounter status: ${encounter.status}`);
    assert(['normal_pack', 'declared', 'elite', 'boss'].includes(encounter.type), `Unsupported encounter type: ${encounter.type}`);
    assert(Number.isInteger(encounter.turn) && encounter.turn >= 0, 'Encounter turn must be a non-negative integer');
    assert(Array.isArray(encounter.foes), 'Encounter needs a foes array');
    assert(encounter.foes.length > 0, 'Encounter needs at least one foe');

    const ids = new Set();
    for (const foe of encounter.foes) {
        assert(foe && typeof foe === 'object', 'Each foe must be an object');
        assert(typeof foe.id === 'string' && foe.id.length > 0 && !ids.has(foe.id), 'Each foe needs a unique non-empty string ID');
        ids.add(foe.id);

        const expected = mobStats(foe.level, foe.role);
        int(foe.level, `${foe.id}.level`, 1);
        int(foe.hp, `${foe.id}.hp`);
        int(foe.maxHp, `${foe.id}.maxHp`);
        int(foe.atk, `${foe.id}.atk`);
        int(foe.def, `${foe.id}.def`);

        assert(foe.maxHp === expected.maxHp, `${foe.id} maxHp does not match ${foe.role} formula`);
        assert(foe.atk === expected.atk, `${foe.id} atk does not match ${foe.role} formula`);
        assert(foe.def === expected.def, `${foe.id} def does not match ${foe.role} formula`);
        assert(foe.hp <= foe.maxHp, `${foe.id} HP exceeds maximum`);
    }

    if (encounter.type === 'declared') {
        const declaredRoles = ['brute', 'archer', 'mender', 'hexer', 'buffer', 'elite', 'boss'];
        assert(encounter.foes.every(foe => declaredRoles.includes(foe.role)), 'Declared encounter contains an unsupported role');
        assert(encounter.rewards?.kind === 'declared', 'Declared encounter reward metadata is required');

        const treasureSource = encounter.rewards.treasureSource ?? null;
        const expectedSource = encounter.foes.some(foe => foe.role === 'boss')
            ? 'boss'
            : encounter.foes.some(foe => foe.role === 'elite')
                ? 'elite'
                : null;

        assert(
            treasureSource === expectedSource,
            'Declared treasure source does not match its roster'
        );
    }

    if (encounter.type === 'normal_pack') {
        const roles = PACK_COMPOSITIONS[encounter.composition];
        assert(Array.isArray(roles), 'Normal pack composition must identify a saved roster');
        assert(encounter.foes.length === roles.length, 'Normal pack size does not match its composition');

        const expectedRoles = [...roles].sort();
        const actualRoles = encounter.foes.map(foe => foe.role).sort();
        assert(JSON.stringify(actualRoles) === JSON.stringify(expectedRoles), 'Normal pack roles do not match its composition');
        assert(encounter.rewards?.kind === 'normal_pack', 'Normal pack reward metadata is required');
        assert(encounter.rewards.foeCount === encounter.foes.length, 'Normal pack reward foeCount does not match its roster');
        int(encounter.rewards.listedPackXp, 'normal pack listedPackXp');
        int(encounter.rewards.autoSalvage, 'normal pack autoSalvage');
    }

    if (encounter.type === 'elite' || encounter.type === 'boss') {
        assert(encounter.foes.length === 1, 'Elite and Boss encounters must contain one foe');
        assert(encounter.foes[0].role === encounter.type, `${encounter.type} encounter needs a ${encounter.type} foe`);
        assert(encounter.rewards?.kind === encounter.type, `${encounter.type} reward metadata is required`);
        int(encounter.rewards.baseKillXp, `${encounter.type} baseKillXp`);
        assert(
            encounter.rewards.treasureSource === encounter.type,
            `${encounter.type} treasure source does not match its type`
        );
    }

    return d;
}

function evaluateAethermoorAchievements(
    beforeState,
    afterState,
    caseResult,
    oneCase,
    recovery
) {
    if (!afterState?.crew) return [];

    afterState.crew.achievements ||= [];
    afterState.stats ||= {};
    const stats = afterState.stats;

    stats.kills = Number(stats.kills || 0);
    stats.elites = Number(stats.elites || 0);
    stats.bosses = Number(stats.bosses || 0);
    stats.caches = Number(stats.caches || 0);
    stats.chests = Number(stats.chests || 0);
    stats.enteredInstanceIds ||= [];
    stats.equippedTrinketIds ||= [];
    stats.potionsUsed = Number(stats.potionsUsed || 0);
    stats.curiosSold = Number(stats.curiosSold || 0);
    stats.mobSilver = Number(stats.mobSilver || 0);
    stats.magpieMatrices = Number(stats.magpieMatrices || 0);
    stats.shopSilver = Number(stats.shopSilver || 0);
    stats.tradeSilver = Number(stats.tradeSilver || 0);
    stats.fled = Number(stats.fled || 0);
    stats.deaths = Number(stats.deaths || 0);
    stats.maxPunchUp = Number(stats.maxPunchUp || 0);
    stats.encountersWon = Number(stats.encountersWon || 0);
    stats.innStays = Number(stats.innStays || 0);
    stats.refits = Number(stats.refits || 0);
    stats.commissionSettlementIds ||= [];
    stats.maxZoneReached = Math.max(
        Number(stats.maxZoneReached || 1),
        currentPhysicalRegionDepth(afterState)
    );

    // Persistent encounters restore the original roster on retry.
    // Credit each previously defeated opponent only once, while keeping
    // ordinary fresh encounters and combat rewards independent.
    const kills = Array.isArray(caseResult?.kills) ? caseResult.kills : [];
    const killEncounter = afterState.encounter;
    const persistentFight = Boolean(
        killEncounter?.instanceId ||
        killEncounter?.outdoorNodeId ||
        killEncounter?.questTerminal?.questId
    );

    if (kills.length > 0 && killEncounter) {
        stats.pendingKillCredits ||= {};
        const creditKey = `fight:${killEncounter.id}`;
        const credited = new Set(
            stats.pendingKillCredits[creditKey] || []
        );

        for (const kill of kills) {
            if (persistentFight && credited.has(kill.id)) continue;
            if (persistentFight) credited.add(kill.id);

            stats.kills += 1;
            if (kill.role === 'elite') stats.elites += 1;
            if (kill.role === 'boss') stats.bosses += 1;

            const gap = Number(kill.level || 0) -
                Number(beforeState?.crew?.level || 1);
            if (gap > stats.maxPunchUp) stats.maxPunchUp = gap;
        }

        if (persistentFight) {
            if (killEncounter.status === 'cleared') {
                delete stats.pendingKillCredits[creditKey];
            } else {
                stats.pendingKillCredits[creditKey] = [...credited];
            }
        }
    }

    if (caseResult?.itemUse?.qtik) stats.potionsUsed += 1;
    if (caseResult?.itemUse?.tansy) stats.potionsUsed += 1;
    if (
        (caseResult?.itemUse?.qtik?.effect === 'cleanse' &&
            Number(caseResult.itemUse.qtik.stacksRemoved || 0) >= 3) ||
        (caseResult?.itemUse?.tansy?.effect === 'cleanse' &&
            Number(caseResult.itemUse.tansy.stacksRemoved || 0) >= 3)
    ) {
        stats.cleanBill = true;
    }
    if (oneCase?.kind === 'consumable' && oneCase.action === 'use') {
        stats.potionsUsed += Number(caseResult?.quantity || 1);
    }

    if (caseResult?.flee?.success === true) {
        stats.fled += 1;
        if (caseResult?.death?.fallen?.length > 0) {
            stats.cleanGetaway = true;
        }
    }

    if (caseResult?.death?.fallen?.length > 0) {
        // A successful escape can respawn a companion whose death
        // was already counted on an earlier turn of this encounter.
        const newlyFallenCount = Array.isArray(caseResult.death.newlyFallen)
            ? caseResult.death.newlyFallen.length
            : caseResult.flee?.success === true
                ? 0
                : 1;

        if (newlyFallenCount > 0) {
            stats.deaths += newlyFallenCount;
        }
    }

    const trinketFeats = afterState.encounter?.trinketFeats || {};
    if (trinketFeats.reactiveEliteKill) stats.trinketReactiveKill = true;
    if (trinketFeats.noDent) stats.trinketNoDent = true;

    const combatFeats = afterState.encounter?.combatFeats || {};
    if (combatFeats.stampede) stats.stampede = true;
    if (combatFeats.cleanSweep) stats.cleanSweep = true;
    if (combatFeats.deadToRights) stats.deadToRights = true;

    const justClearedEncounter =
        afterState.encounter?.status === 'cleared' &&
        beforeState?.encounter?.status !== 'cleared';

    const activeArchers = (afterState.crew.shadows?.active || [])
        .filter(entry => entry?.type === 'archer')
        .reduce((sum, entry) => sum + Number(entry.count || 0), 0);
    if (
        activeArchers >= 2 &&
        (afterState.encounter?.status === 'active' || justClearedEncounter)
    ) {
        stats.shadowFiringSquad = true;
    }

    if (justClearedEncounter) {
        const enc = afterState.encounter;
        stats.mobSilver += Number(caseResult?.rewards?.silver || 0);
        if (Array.isArray(caseResult?.rewards?.keystoneSalvage)) {
            stats.magpieMatrices += caseResult.rewards.keystoneSalvage.length;
        }
        stats.encountersWon += 1;

        const hadEliteOrBoss = (enc.foes || []).some(
            foe => foe.role === 'elite' || foe.role === 'boss'
        );
        const hadBoss = (enc.foes || []).some(
            foe => foe.role === 'boss'
        );

        if (trinketFeats.doubleIcePatch && hadBoss) {
            stats.trinketFlashFreeze = true;
        }
        if (
            combatFeats.usedBodyguard === true &&
            combatFeats.nonBodyguardQtik !== true &&
            hadEliteOrBoss
        ) {
            stats.holdTheLine = true;
        }
        if (combatFeats.fullSwarm) stats.fullSwarm = true;

        if (Number(enc.turn || 0) === 1) {
            const fightingLevel = Number(
                beforeState?.crew?.level ??
                afterState.crew?.level ??
                1
            );

            if (
                (enc.foes || []).some(
                    foe => foe.role === 'elite' &&
                        Number(foe.level) > fightingLevel
                )
            ) {
                stats.blitz = true;
            }
        }

        if (
            (enc.foes || []).some(foe => foe.role === 'boss' && foe.reinforcementsCalled === true) ||
            (Array.isArray(enc.reinforcementLog) && enc.reinforcementLog.length > 0)
        ) {
            stats.bringYourFriends = true;
        }
        if (
            Array.isArray(enc.shadowWarderSacrificeUsed) &&
            enc.shadowWarderSacrificeUsed.length > 0
        ) {
            stats.shadowNotToday = true;
        }
        if (combatFeats.pureShadow) stats.pureShadow = true;

        if (enc.crewTookDamage !== true && hadEliteOrBoss) {
            stats.untouchable = true;
        }

        if (hadBoss && Number(enc.potionsUsed || 0) === 0) {
            stats.dryPowder = true;
        }

        const uses = enc.potionUsesByCharacter || {};
        if (Number(uses.qtik || 0) >= 4 || Number(uses.tansy || 0) >= 4) {
            stats.ironStomach = true;
        }

        if (caseResult?.death?.newlyFallen?.length > 0 && !caseResult.death.totalDefeat) {
            stats.noOneLeftBehind = true;
        }

        if (combatFeats.byAHair) stats.byAHair = true;
    }

    if (
        oneCase?.kind === 'shadows' &&
        oneCase.action === 'bind_imprints' &&
        Array.isArray(caseResult?.bound)
    ) {
        if (
            caseResult.bound.some(
                entry =>
                    entry &&
                    entry.isNew === false &&
                    Number(entry.shadowTier) > Number(entry.previousTier || 0)
            )
        ) {
            stats.shadowUpgrade = true;
        }
    }
    if (oneCase?.kind === 'shadows' && oneCase.action === 'replace') {
        if (
            Number(caseResult?.shadow?.shadowTier || 0) >
            Number(caseResult?.previous?.shadowTier || 0)
        ) {
            stats.shadowUpgrade = true;
        }
    }

    if (oneCase?.kind === 'world' && oneCase.action === 'swerve_onward') {
        stats.offRoader = true;
    }
    if (caseResult?.zoneTransition?.flavor?.splinterVariant === true) {
        stats.dejaVu = true;
    }

    if (
        (oneCase?.kind === 'travel' || oneCase?.kind === 'investigate_sign') &&
        caseResult?.created
    ) {
        if (caseResult.event === 'hidden_cache') stats.caches += 1;
    }
    if (Array.isArray(caseResult?.rumorArrivals)) {
        for (const arrival of caseResult.rumorArrivals) {
            if (arrival?.finding === 'hidden_cache') stats.caches += 1;
        }
    }

    const recordedCaches =
        Object.values(afterState.travelSteps || {}).filter(s => s?.event === 'hidden_cache').length +
        Object.values(afterState.trailSignSteps || {}).filter(s => s?.event === 'hidden_cache').length +
        Object.values(afterState.leads || {}).filter(l => l?.arrivalResolution?.finding === 'hidden_cache').length;
    if (recordedCaches > stats.caches) {
        stats.caches = recordedCaches;
    }

    // Historical investigation credit is included by landmarkProgress().
    stats.landmarks = landmarkProgress(afterState);

    if (oneCase?.kind === 'instance' && caseResult?.created) {
        if (oneCase.action === 'open_chest') stats.chests += 1;
        if (
            oneCase.action === 'enter' &&
            caseResult.instanceId &&
            !stats.enteredInstanceIds.includes(caseResult.instanceId)
        ) {
            stats.enteredInstanceIds.push(caseResult.instanceId);
        }
    }

    if (
        oneCase?.kind === 'travel' &&
        caseResult?.created &&
        caseResult.autoEnteredInstance?.id &&
        !stats.enteredInstanceIds.includes(caseResult.autoEnteredInstance.id)
    ) {
        stats.enteredInstanceIds.push(caseResult.autoEnteredInstance.id);
    }

    if (oneCase?.kind === 'curio' && oneCase.action === 'sell') {
        stats.curiosSold += 1;
        stats.shopSilver += Number(caseResult?.silverGained || 0);
    }
    if (
        oneCase?.kind === 'vendor' &&
        oneCase.action === 'commit'
    ) {

        /*
         * Reclamation credit is not income. Only actual proceeds
         * from equipment and Matrix sales count as shop earnings.
         */
        stats.shopSilver += Number(
            caseResult?.receipt?.proceeds || 0
        );

        const receipt = caseResult?.receipt;

        if (
            receipt?.settlementId &&
            Array.isArray(receipt.work) &&
            receipt.work.some(line => line.service === 'commission')
        ) {
            const receiptSettlement =
                afterState.world?.settlements?.[receipt.settlementId];
            const canonicalTownId =
                receiptSettlement?.canonicalSettlementId ||
                receipt.settlementId;
            stats.commissionSettlementIds ||= [];
            if (!stats.commissionSettlementIds.includes(canonicalTownId)) {
                stats.commissionSettlementIds.push(canonicalTownId);
            }
        }

        if (Array.isArray(receipt?.refitted) && receipt.refitted.length > 0) {
            stats.refits += receipt.refitted.length;
        }

        for (const refit of receipt?.refitted || []) {
            if (
                refit?.item?.trinket?.id &&
                Number(refit.item.rawStat) >
                    Number(refit.previous?.stat ?? refit.previous?.rawStat ?? 0)
            ) {
                stats.freshEdge = true;
            }
        }
    }

    if (oneCase?.kind === 'herbalist' && oneCase.action === 'commit') {
        stats.shopSilver += Number(caseResult?.receipt?.proceeds || 0);
    }

    if (
        oneCase?.kind === 'inn' &&
        oneCase.action === 'commit' &&
        caseResult?.restRecovery
    ) {
        stats.innStays += 1;
        if (caseResult.restRecovery.roomId === 'luxurious_room') {
            stats.highRoller = true;
        }
    }

    const shopSettlement = beforeState
        ? currentZoneSettlement(beforeState) ||
          (beforeState.world?.zones?.[beforeState.zone]
              ? savedPrimarySettlement(beforeState, beforeState.zone)
              : null)
        : null;
    const shopDiscount = settlementRepDiscount(
        beforeState,
        shopSettlement
    );

    if (
        (
            oneCase?.kind === 'vendor' &&
            oneCase.action === 'commit' &&
            (caseResult?.receipt?.work?.length || 0) > 0 &&
            shopDiscount.smithPct > 0
        ) ||
        (oneCase?.kind === 'herbalist' &&
            oneCase.action === 'commit' &&
            (caseResult?.receipt?.choices || []).some(c => c.side === 'buy') &&
            shopDiscount.herbalistPct > 0) ||
        (oneCase?.kind === 'inn' &&
            oneCase.action === 'commit' &&
            caseResult?.created &&
            shopDiscount.innFlatOff > 0 &&
            (caseResult?.receipt?.choices || []).reduce(
                (sum, c) => sum + Number(c.unitPrice || 0) * Number(c.quantity || 0),
                0
            ) >= 3)
    ) {
        stats.friendsHighPlaces = true;
    }

    if (
        oneCase?.kind === 'trade' &&
        ['settle', 'settle_all'].includes(oneCase.action)
    ) {
        const settled = Array.isArray(caseResult?.settlements)
            ? caseResult.settlements
            : caseResult?.status === 'sold'
                ? [caseResult]
                : [];

        for (const entry of settled) {
            if (entry.status !== 'sold') continue;
            stats.tradeSilver += Number(entry.silverGained || 0);
            if (entry.marketResult === 'bidding_war') {
                stats.biddingWar = true;
            }
            if (entry.marketResult === 'whale_collector_buyout') {
                stats.whaleBuyout = true;
            }
        }
        if (
            oneCase.action === 'settle_all' &&
            settled.length >= 3 &&
            settled.every(entry => entry.status === 'sold')
        ) {
            stats.fullHouse = true;
        }
    }

    // 2. Inspect current state snapshots
    const completedQuests = ensureQuestJournal(afterState).completed || [];
    const completedSiteContracts = completedQuests.filter(
        q => q?.contractType === 'site'
    ).length;

    const completedInTown = completedQuests.some(q => q?.inTown === true);
    const investigatedRumors = Object.values(afterState.leads || {}).filter(
        lead => lead?.kind === 'rumor' && lead.status === 'investigated' && lead.testOnly !== true
    ).length;
    const allInstances = Object.values(afterState.instances || {});
    const exhaustedInstances = allInstances.filter(i => i?.status === 'exhausted').length;
    const hiddenInstances = allInstances.filter(i => i?.kind === 'hidden').length;
    const completedRegionMaps = Object.values(afterState.world?.zones || {}).filter(zoneRec => {
        const mapNodes = Object.values(zoneRec?.regionMap?.nodes || {})
            .filter(node => node?.kind !== 'border');
        return mapNodes.length > 0 && mapNodes.every(node => node.explored === true);
    }).length;

    const visitedGeographies = new Set(
        Object.values(afterState.world?.zones || {})
            .filter(zoneRec =>
                zoneRec?.visited === true &&
                zoneRec.regionMap?.enRoute !== true
            )
            .map(zoneRec => zoneRec?.geography?.profile)
    );

    const repTiers = new Set(
        Object.values(afterState.reputation || {}).map(r => r?.tier)
    );

    const tansyWorn = TANSY_SLOTS
        .map(slot => afterState.crew.gear?.tansy?.[slot])
        .filter(item => item && Number(item.stat ?? item.rawStat) > 0);
    const qtikWorn = QTIK_SLOTS
        .map(slot => afterState.crew.gear?.qtik?.[slot])
        .filter(item => item && Number(item.stat ?? item.rawStat) > 0);
    const allWorn = [...tansyWorn, ...qtikWorn];
    const all13Filled =
        tansyWorn.length === TANSY_SLOTS.length &&
        qtikWorn.length === QTIK_SLOTS.length;

    const ownedEquipment = [
        ...allWorn,
        ...(afterState.inventory?.bagReserves || []).filter(isCrewEquipment)
    ];
    const hasFarTraveledRefit = ownedEquipment.some(
        item => Array.isArray(item?.refitZones) &&
            item.refitZones.length >= 3
    );

    const rarityRank = item => ({
        common: 1,
        uncommon: 2,
        rare: 3,
        epic: 4,
        legendary: 5
    }[String(item?.rarity || 'common').toLowerCase()] || 1);
    const wornRarities = new Set(
        allWorn.map(item => String(item.rarity || 'Common').toLowerCase())
    );

    const wornTansyTrinket = equippedTrinket(afterState.crew, 'tansy');
    const wornQtikTrinket = equippedTrinket(afterState.crew, 'qtik');
    for (const worn of [wornTansyTrinket, wornQtikTrinket]) {
        if (worn?.trinket?.id && !stats.equippedTrinketIds.includes(worn.trinket.id)) {
            stats.equippedTrinketIds.push(worn.trinket.id);
        }
    }

    const shadowDeckRoles = new Set(
        (afterState.crew.shadows?.deck || [])
            .map(entry => entry?.type)
            .filter(Boolean)
    );

    const checks = {
        first_blood: stats.encountersWon >= 1,
        kills_10: stats.kills >= 10,
        kills_50: stats.kills >= 50,
        kills_100: stats.kills >= 100,
        kills_250: stats.kills >= 250,
        elite_1: stats.elites >= 1,
        elite_5: stats.elites >= 5,
        elite_10: stats.elites >= 10,
        boss_5: stats.bosses >= 5,
        boss_10: stats.bosses >= 10,
        sovereign_down: stats.bosses >= 1,
        boss_3: stats.bosses >= 3,
        untouchable: Boolean(stats.untouchable),
        punching_up: stats.maxPunchUp >= 5,
        severe_disparity: stats.maxPunchUp >= 10,
        bring_your_friends: Boolean(stats.bringYourFriends),
        hold_the_line: Boolean(stats.holdTheLine),
        full_swarm: Boolean(stats.fullSwarm),
        stampede: Boolean(stats.stampede),
        clean_sweep: Boolean(stats.cleanSweep),
        dead_to_rights: Boolean(stats.deadToRights),
        blitz: Boolean(stats.blitz),
        clean_bill: Boolean(stats.cleanBill),
        pure_shadow: Boolean(stats.pureShadow),
        by_a_hair: Boolean(stats.byAHair),
        dry_powder: Boolean(stats.dryPowder),
        no_one_left_behind: Boolean(stats.noOneLeftBehind),
        iron_stomach: Boolean(stats.ironStomach),
        tactical_withdrawal: stats.fled >= 1,
        clean_getaway: Boolean(stats.cleanGetaway),
        stonebound: stats.deaths >= 1,
        zone_2: stats.maxZoneReached >= 2,
        zone_5: stats.maxZoneReached >= 5,
        zone_10: stats.maxZoneReached >= 10,
        zone_15: stats.maxZoneReached >= 15,
        zone_high_peaks:
            visitedGeographies.has('snowline') ||
            visitedGeographies.has('high_mountain'),
        zone_deep_waters:
            visitedGeographies.has('ocean') ||
            visitedGeographies.has('floating_city') ||
            visitedGeographies.has('underwater'),
        off_roader:
            Boolean(stats.offRoader) ||
            Object.values(afterState.world?.zones || {}).some(z =>
                (z?.visited === true && z.regionMap?.enRoute !== true && z?.flavor?.swerved === true) ||
                (z?.onwardOptions || []).some(o => o?.swerved === true)
            ),
        deja_vu:
            Boolean(stats.dejaVu) ||
            Object.values(afterState.world?.zones || {}).some(
                z =>
                    z?.visited === true &&
                    z.regionMap?.enRoute !== true &&
                    z?.flavor?.splinterVariant === true
            ),
        cache_1: stats.caches >= 1,
        cache_10: stats.caches >= 10,
        cache_50: stats.caches >= 50,
        cache_100: stats.caches >= 100,
        chest_1: stats.chests >= 1,
        chest_10: stats.chests >= 10,
        chest_50: stats.chests >= 50,
        chest_100: stats.chests >= 100,
        instance_1: stats.enteredInstanceIds.length >= 1,
        instance_10: stats.enteredInstanceIds.length >= 10,
        instance_50: stats.enteredInstanceIds.length >= 50,
        instance_100: stats.enteredInstanceIds.length >= 100,
        site_cleared: exhaustedInstances >= 1,
        off_the_charts: hiddenInstances >= 1,
        cartographer_1: completedRegionMaps >= 1,
        cartographer_3: completedRegionMaps >= 3,
        cartographer_5: completedRegionMaps >= 5,
        cartographer_10: completedRegionMaps >= 10,
        trail_sign_1: stats.landmarks >= 1,
        trail_sign_10: stats.landmarks >= 10,
        trail_sign_25: stats.landmarks >= 25,
        rumor_1: investigatedRumors >= 1,
        rumor_10: investigatedRumors >= 10,
        rumor_50: investigatedRumors >= 50,
        rumor_100: investigatedRumors >= 100,
        rank_d: completedSiteContracts >= 1,
        rank_c: completedSiteContracts >= 3,
        rank_b: completedSiteContracts >= 6,
        local_fixer: completedInTown,
        quest_1: completedQuests.length >= 1,
        quest_5: completedQuests.length >= 5,
        quest_20: completedQuests.length >= 20,
        rep_known: repTiers.has('Known') || repTiers.has('Well Respected') || repTiers.has('Renowned'),
        rep_respected: repTiers.has('Well Respected') || repTiers.has('Renowned'),
        rep_renowned: repTiers.has('Renowned'),
        proper_kit: wornRarities.has('uncommon') || wornRarities.has('rare') || wornRarities.has('epic') || wornRarities.has('legendary'),
        fine_workmanship: wornRarities.has('rare') || wornRarities.has('epic') || wornRarities.has('legendary'),
        relic_grade: wornRarities.has('epic') || wornRarities.has('legendary'),
        full_kit_tansy: tansyWorn.length === TANSY_SLOTS.length,
        full_kit_qtik: qtikWorn.length === QTIK_SLOTS.length,
        full_kit_crew: all13Filled,
        all_uncommon_gear: all13Filled && allWorn.every(i => rarityRank(i) >= 2),
        all_rare_gear: all13Filled && allWorn.every(i => rarityRank(i) >= 3),
        all_epic_gear: all13Filled && allWorn.every(i => rarityRank(i) >= 4),
        fresh_edge: Boolean(stats.freshEdge),
        refit_far_traveled: hasFarTraveledRefit,
        commission_three_towns: stats.commissionSettlementIds.length >= 3,
        high_roller: Boolean(stats.highRoller),
        friends_high_places: Boolean(stats.friendsHighPlaces),
        field_medicine: stats.potionsUsed >= 1,
        curio_broker: stats.curiosSold >= 5,
        bidding_frenzy: Boolean(stats.biddingWar),
        whale_bait: Boolean(stats.whaleBuyout),
        full_house: Boolean(stats.fullHouse),
        mob_silver_100: stats.mobSilver >= 100,
        mob_silver_500: stats.mobSilver >= 500,
        mob_silver_1000: stats.mobSilver >= 1000,
        shop_silver_100: stats.shopSilver >= 100,
        shop_silver_500: stats.shopSilver >= 500,
        shop_silver_1000: stats.shopSilver >= 1000,
        trade_silver_100: stats.tradeSilver >= 100,
        trade_silver_500: stats.tradeSilver >= 500,
        trade_silver_1000: stats.tradeSilver >= 1000,
        shadow_first: shadowDeckRoles.size >= 1,
        shadow_choir: shadowDeckRoles.size >= 4,
        shadow_upgrade: Boolean(stats.shadowUpgrade),
        shadow_firing_squad: Boolean(stats.shadowFiringSquad),
        shadow_not_today: Boolean(stats.shadowNotToday),
        trinket_first: stats.equippedTrinketIds.length >= 1,
        trinket_pair: Boolean(wornTansyTrinket && wornQtikTrinket),
        trinket_reliquary: stats.equippedTrinketIds.length >= 4,
        trinket_stop_hitting: Boolean(stats.trinketReactiveKill),
        trinket_no_dent: Boolean(stats.trinketNoDent),
        trinket_flash_freeze: Boolean(stats.trinketFlashFreeze),
        trinket_collateral: stats.magpieMatrices >= 3
    };

    for (const lvl of [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]) {
        checks[`level_${lvl}`] = afterState.crew.level >= lvl;
    }

    const already = new Set(afterState.crew.achievements);
    const newlyUnlocked = [];

    for (const ach of AETHERMOOR_ACHIEVEMENTS) {
        if (!already.has(ach.id) && checks[ach.id] === true) {
            newlyUnlocked.push(ach);
        }
    }

    if (newlyUnlocked.length === 0) return [];

    const beforeStats = derived(afterState.crew);

    for (const ach of newlyUnlocked) {
        afterState.crew.achievements.push(ach.id);
    }

    const afterStats = derived(afterState.crew);
    const qtikHpDelta = afterStats.qtikMaxHp - beforeStats.qtikMaxHp;
    const tansyHpDelta = afterStats.tansyMaxHp - beforeStats.tansyMaxHp;

    if (afterState.crew.qtik.hp > 0 && qtikHpDelta > 0) {
        afterState.crew.qtik.hp = Math.min(
            afterStats.qtikMaxHp,
            afterState.crew.qtik.hp + qtikHpDelta
        );
    }
    if (afterState.crew.tansy.hp > 0 && tansyHpDelta > 0) {
        afterState.crew.tansy.hp = Math.min(
            afterStats.tansyMaxHp,
            afterState.crew.tansy.hp + tansyHpDelta
        );
    }

    afterState.crew.qtik.maxHp = afterStats.qtikMaxHp;
    afterState.crew.qtik.def = afterStats.def;
    afterState.crew.qtik.regen = afterStats.regen;
    afterState.crew.tansy.maxHp = afterStats.tansyMaxHp;

    /*
     * One-time rewards pay atomically with the genuinely new unlock,
     * inside the same detached state and serialized save. Migration,
     * reloads and message replay never reach this block for old IDs.
     * System gifts go straight to the purse and shared stock; they are
     * not shop, trade or combat income and never touch those counters.
     */
    const oneTimeRewards = achievementUnlockRewards(newlyUnlocked);

    if (oneTimeRewards.silver > 0) {
        afterState.crew.purse = int(
            afterState.crew.purse,
            'crew purse'
        ) + oneTimeRewards.silver;
    }

    if (oneTimeRewards.consumables.length > 0) {
        afterState.inventory ||= {};
        normalizeConsumableInventory(afterState.inventory);

        for (const entry of oneTimeRewards.consumables) {
            const definition = consumableDefinition(entry.id);
            let stock = afterState.inventory.consumables.find(
                item => item.id === entry.id
            );

            if (!stock) {
                stock = {
                    id: entry.id,
                    name: cosmeticStockName(
                        afterState,
                        potionCosmeticStockKey(entry.id),
                        definition.name,
                        definition.purchaseZone ?? afterState.zone
                    ),
                    type: definition.type,
                    quantity: 0,
                    recipient: null
                };
                afterState.inventory.consumables.push(stock);
            }

            stock.quantity += entry.quantity;
        }
    }

    return newlyUnlocked;
}

function checkTape(state) {
    return {
        player: [
            roll(state, 6),
            roll(state, 6),
            roll(state, 6)
        ],
        enemy: [
            roll(state, 6),
            roll(state, 6),
            roll(state, 6)
        ]
    };
}

function dealDamage(state, target, amount, kills) {
    const hits = [];
    let remaining = Number(amount);
    let current = target;

    assert(
        Number.isFinite(remaining) && remaining >= 0,
        `Damage must be a finite non-negative number: ${amount}`
    );

    while (current && remaining > 0) {
        const applied = Math.min(current.hp, remaining);

        current.hp -= applied;
        remaining -= applied;

        hits.push({
            id: current.id,
            damage: applied,
            hp: current.hp,
            overkillAfterHit: remaining
        });

        if (current.hp === 0) {
            kills.push({
                id: current.id,
                level: current.level,
                role: current.role
            });
        }

        if (remaining > 0) {
            // Spill into the living foe with the lowest current HP.
            // Encounter order breaks ties.
            current = live(state)
                .map(foe => ({
                    foe,
                    index: state.encounter.foes.indexOf(foe)
                }))
                .sort((a, b) =>
                    a.foe.hp - b.foe.hp || a.index - b.index
                )[0]?.foe ?? null;
        } else {
            current = null;
        }
    }

    return hits;
}

function resolveClearedPackDrop(state) {
    const encounter = state.encounter;
    const ordinaryPack =
        encounter.type === 'normal_pack' ||
        (
            encounter.type === 'declared' &&
            encounter.foes.every(foe =>
                ['brute', 'archer', 'mender', 'hexer', 'buffer']
                    .includes(foe.role)
            ) &&
            !encounter.reinforcementLog?.length
        );

    // Quest-terminal fights have their own reward path.
    if (!ordinaryPack || encounter.questTerminal) return null;

    assert(
        encounter.packDropRoll == null,
        'This pack already has a drop roll'
    );

    /*
     * Ordinary pack treasure is category-first: mostly nothing beyond
     * automatic silver salvage, with occasional merchandise or an
     * Uncommon Matrix. The roll locks on the encounter for replay
     * protection; the grant itself applies to saved state immediately.
     */
    const receipt = rollTreasureFromState(
        state,
        'pack',
        {
            zone: encounter.zone,
            sourceId: `${encounter.id}:pack-drop`
        }
    );

    encounter.packDropRoll = receipt.roll;

    return {
        ...receipt,
        result: receipt.category === 'nothing'
            ? 'auto_salvage_only'
            : `treasure_${receipt.category}`
    };
}

/*
 * Convert a treasure receipt into displayable loot entries for victory
 * receipts and narration. The grants themselves are already applied to
 * saved state by rollTreasureFromState().
 */
function treasureLootEntries(receipt) {
    if (!receipt) return [];

    const entries = [];

    if (receipt.item) entries.push(receipt.item);

    if (receipt.matrix) {
        const rarityInfo = LOOT_RARITY_INFO[receipt.matrix.rarity];

        entries.push({
            kind: 'matrix',
            name: matrixDisplayName(receipt.matrix, true),
            rarity: rarityInfo.label,
            rarityColor: rarityInfo.color,
            matrix: clone(receipt.matrix)
        });
    }

    if (receipt.curio) {
        entries.push({ kind: 'curio', curio: clone(receipt.curio) });
    }

    if (receipt.silver) {
        entries.push({ kind: 'silver', silver: receipt.silver });
    }

    if (receipt.consumable) {
        entries.push({
            kind: 'consumable',
            item: clone(receipt.consumable)
        });
    }

    return entries;
}

function finalizeEncounterRewards(state, slainIds) {
    const encounter = state.encounter;
    const crew = state.crew;

    assert(encounter?.rewards, 'Encounter has no locked reward data');
    state.inventory ||= {};
    state.inventory.bagReserves ||= [];
    state.inventory.activeTradeListings ||= [];
    assert(
        Array.isArray(state.inventory.bagReserves) &&
        Array.isArray(state.inventory.activeTradeListings),
        'Encounter reward inventory must contain arrays'
    );

    if (live(state).length > 0) {
        return {
            xp: 0,
            xpBonus: null,
            silver: 0,
            keystoneSalvage: [],
            resolved: false,
            encounterCleared: false,
            loot: [],
            treasure: null,
            trophies: []
        };
    }

    assert(
        encounter.rewards.resolved !== true,
        'Encounter rewards have already been resolved'
    );

    let xp = 0;
    let silver = 0;
    const loot = [];
    let treasure = null;

    const rewards = encounter.rewards;
    const treasureSourceId = `${encounter.id}:treasure`;

    if (
        encounter.type === 'normal_pack' ||
        encounter.type === 'declared'
    ) {
        xp = encounter.foes.reduce(
            (total, foe) => total + xpForKill(crew.level, foe),
            0
        );
        silver = encounter.foes.reduce(
            (total, foe) => total + silverForKill(foe),
            0
        );

        if (
            encounter.type === 'declared' &&
            rewards.treasureSource
        ) {
            treasure = rollTreasureFromState(
                state,
                rewards.treasureSource,
                {
                    zone: encounter.zone,
                    sourceId: treasureSourceId
                }
            );
            loot.push(...treasureLootEntries(treasure));
        }
    } else if (
        encounter.type === 'elite' ||
        encounter.type === 'boss'
    ) {
        const foe = encounter.foes[0];
        assert(
            new Set(slainIds).has(foe.id),
            'Elite/Boss clear requires its slain foe'
        );

        xp = xpForKill(crew.level, foe);
        silver = silverForKill(foe);

        assert(
            rewards.treasureSource === encounter.type,
            'Elite/Boss treasure source does not match its type'
        );

        treasure = rollTreasureFromState(
            state,
            encounter.type,
            {
                zone: encounter.zone,
                sourceId: treasureSourceId
            }
        );
        loot.push(...treasureLootEntries(treasure));

    } else {
        throw new Error(
            `Unsupported encounter reward type: ${encounter.type}`
        );
    }

    /*
     * Achievement XP privileges apply once to the complete encounter
     * XP after ordinary level-gap adjustments. Combat silver remains
     * tied to enemy levels and receives no achievement modifier.
     *
     * The detached quote breakdown travels with the rewards so victory
     * receipts and System cards can distinguish base XP from the
     * permanent System privilege contribution.
     */
    const combatXpQuote = achievementXpQuote(crew, xp, 'combat');
    xp = combatXpQuote.totalXp;

    const xpBonus = combatXpQuote.bonusXp > 0
        ? {
            baseXp: combatXpQuote.baseXp,
            bonusPct: combatXpQuote.bonusPct,
            bonusXp: combatXpQuote.bonusXp
        }
        : null;

    /*
     * Magpie's Fang: hidden post-victory Matrix salvage gauge stored in
     * integer tenths (1000 === 100.0%) on crew.magpieGauge so players
     * cannot swap-cheese near payout. Only victorious encounters with
     * Tansy standing advance the gauge (1× Pack, 2× Elite, 3× Boss).
     * Each 1000 crossed carries overflow and rolls Uncommon vs. Rare
     * snapped to the encounter's regional equipmentLevel.
     */
    const keystoneSalvage = [];

    const magpieItem = equippedTrinket(crew, 'tansy');

    if (
        magpieItem?.trinket?.id === 'magpie_fang' &&
        crew.tansy.hp > 0
    ) {
        const equipLv = zoneEquipmentLevel(state, encounter.zone);
        const profile = magpieSalvageProfile(
            magpieItem,
            derived(crew).luk,
            equipLv
        );
        const weight =
            encounter.type === 'boss' ||
            encounter.foes.some(foe => foe.role === 'boss')
                ? 3
                : encounter.type === 'elite' ||
                  encounter.foes.some(foe => foe.role === 'elite')
                    ? 2
                    : 1;

        crew.magpieGauge =
            int(Number(crew.magpieGauge || 0), 'crew.magpieGauge') +
            profile.packRateTenths * weight;

        while (crew.magpieGauge >= 1000) {
            crew.magpieGauge -= 1000;
            const rareRoll = roll(state, 100);
            const rarity = rareRoll <= profile.rareChance
                ? 'rare'
                : 'uncommon';
            const matrix = addAetherMatrix(
                state.inventory,
                createAetherMatrix(state, rarity, encounter.zone)
            );
            const rarityInfo = LOOT_RARITY_INFO[matrix.rarity];

            keystoneSalvage.push(clone(matrix));
            loot.push({
                kind: 'matrix',
                name: matrixDisplayName(matrix, true),
                rarity: rarityInfo.label,
                rarityColor: rarityInfo.color,
                matrix: clone(matrix),
                source: 'magpie_fang'
            });
        }
    }

    const packDrop = resolveClearedPackDrop(state);
    loot.push(...treasureLootEntries(packDrop));

    encounter.status = 'cleared';
    encounter.rewards.resolved = true;

    if (encounter.questTerminal) {
        const linkedQuest = findQuestById(state, encounter.questTerminal.questId);
        if (
            linkedQuest?.status === 'in_progress' &&
            linkedQuest.targetId === encounter.questTerminal.targetId
        ) {
            linkedQuest.terminalThreat ||= {
                kind: encounter.questTerminal.kind,
                zone: encounter.questTerminal.zone,
                revealed: true,
                resolved: false
            };
            linkedQuest.terminalThreat.encounterId = encounter.id;
            linkedQuest.terminalThreat.resolved = true;
        }
    }

    return {
        xp,
        xpBonus,
        silver,
        keystoneSalvage,
        resolved: true,
        encounterCleared: true,
        loot,
        treasure,
        packDrop,
        trophies: []
    };
}

function applyConsumableItem(state, item, recipient) {
    const crew = state.crew;
    const encounter = state.encounter;

    assert(recipient === 'qtik' || recipient === 'tansy', `Invalid potion recipient: ${recipient}`);
    const definition = consumableDefinition(item);
    assert(definition, `Unsupported consumable: ${item}`);

    normalizeConsumableInventory(state.inventory);
    const potionUses = normalizeEncounterPotionUses(encounter);
    assert(potionUses[recipient] < 4, `${recipient} has already used four potions this encounter`);

    const entry = state.inventory.consumables.find(e => e.id === item);
    assert(entry && entry.quantity > 0, `No ${item} remains in shared stock`);

    const itemName = entry.name || definition.name;
    entry.quantity -= 1;
    if (entry.quantity === 0) {
        state.inventory.consumables = state.inventory.consumables.filter(e => e.id !== item);
    }
    potionUses[recipient] += 1;
    encounter.potionsUsed = potionUses.qtik + potionUses.tansy;

    if (definition.type === 'potion') {
        const amount = definition.heal;
        const character = crew[recipient];
        const stats = derived(crew);
        const maxHp = recipient === 'qtik' ? stats.qtikMaxHp : stats.tansyMaxHp;
        const beforeHp = character.hp;
        character.hp = Math.min(maxHp, character.hp + amount);

        return {
            item, itemName, recipient, effect: 'heal', requested: amount,
            healed: character.hp - beforeHp, hp: character.hp, maxHp,
            potionsUsed: encounter.potionsUsed
        };
    }

    // Stamp immunity with the current turn so it covers all three exchanges
    // and expires automatically on the next resolveTurn increment.
    const cleansed = [];

    for (const foe of encounter.foes) {
        const hex = Number(encounter.hexStacks?.[foe.id] || 0);
        const passive = Number(foe.passiveStacks || 0);

        if (hex > 0) {
            cleansed.push({ id: foe.id, type: 'hex', stacks: hex });
        }
        if (passive > 0 && foe.passive) {
            cleansed.push({ id: foe.id, type: foe.passive, stacks: passive });
        }
    }

    let stacksRemoved = Object.values(encounter.hexStacks || {})
        .reduce((total, stacks) => total + Number(stacks), 0);
    encounter.hexStacks = {};

    for (const foe of encounter.foes) {
        if (!['elite', 'boss'].includes(foe.role)) continue;
        stacksRemoved += Number(foe.passiveStacks || 0);
        foe.passiveStacks = 0;
    }
    encounter.debuffImmunityTurn = encounter.turn;

    return {
        item, itemName, recipient, effect: 'cleanse', scope: 'crew',
        stacksRemoved, cleansed, immunityTurn: encounter.turn,
        note: 'All Hex and Elite/Boss passive stacks cleared; new applications blocked for this turn.',
        potionsUsed: encounter.potionsUsed
    };
}

const ELITE_TELEGRAPHS = [
    'berserk_heavy_windup',
    'spiked_carapace',
    'sweeping_cleave',
    'aether_drain'
];

const BOSS_TELEGRAPHS = [
    ...ELITE_TELEGRAPHS,
    'call_reinforcements'
];

/*
 * Enemy specialist roles whose Exchange actions define Clean Sweep
 * eligibility. A specialist that is knocked down, Stunned, disrupted
 * by Visor, or blocked by cleansing immunity has not successfully
 * performed its role action.
 */
const SPECIALIST_ROLES = ['archer', 'mender', 'hexer', 'buffer'];



function passiveStates(encounter) {
    return encounter.foes
        .filter(foe =>
            foe.hp > 0 &&
            ['elite', 'boss'].includes(foe.role) &&
            foe.passive
        )
        .map(foe => {
            foe.passiveStacks =
                Number(foe.passiveStacks || 0);

            return {
                foe,
                name: foe.passive,
                stacks: foe.passiveStacks
            };
        });
}

function passiveAttackPenalty(encounter) {
    return passiveStates(encounter)
        .filter(passive =>
            passive.name === 'withering_lethargy'
        )
        .reduce(
            (total, passive) =>
                total + 2 * enemyTier(passive.foe.level) * passive.stacks,
            0
        );
}

function passiveDefensePenalty(encounter) {
    return passiveStates(encounter)
        .filter(passive =>
            passive.name === 'armor_sunder'
        )
        .reduce(
            (total, passive) =>
                total + 2 * enemyTier(passive.foe.level) * passive.stacks,
            0
        );
}

function passiveRegenPenalty(encounter) {
    return passiveStates(encounter)
        .filter(passive =>
            passive.name === 'grave_chill'
        )
        .reduce(
            (total, passive) =>
                total + 2 * enemyTier(passive.foe.level) * passive.stacks,
            0
        );
}

function passiveBleedBonus(encounter) {
    return passiveStates(encounter)
        .filter(passive =>
            passive.name === 'serrated_bleed'
        )
        .reduce(
            (total, passive) =>
                total + enemyTier(passive.foe.level) * passive.stacks,
            0
        );
}

function chooseNextTelegraph(foe, rollValue) {
    assert(
        foe && ['elite', 'boss'].includes(foe.role),
        'Only elite and boss foes can have telegraphs'
    );

    const pool =
        foe.role === 'boss' &&
        foe.reinforcementsCalled !== true
            ? BOSS_TELEGRAPHS
            : ELITE_TELEGRAPHS;

    const rollIndex =
        ((Number(rollValue) - 1) % pool.length + pool.length) %
        pool.length;

    const previous =
        foe.nextTelegraph ||
        foe.lastCancelledTelegraph ||
        null;

    let selected = pool[rollIndex];

    if (selected === previous) {
        selected = pool[(rollIndex + 1) % pool.length];
    }

    return selected;
}
function telegraphLabel(telegraph) {
    const labels = {
        berserk_heavy_windup: 'Berserk / Heavy Wind-Up',
        spiked_carapace: 'Spiked Carapace / Thorns Guard',
        sweeping_cleave: 'Sweeping Cleave / Shockwave',
        aether_drain: 'Aether-Drain / Life-Siphon',
        call_reinforcements: 'Call Reinforcements'
    };

    return labels[telegraph] || telegraph;
}

function telegraphEffects(foe) {
    if (!foe || !['elite', 'boss'].includes(foe.role)) {
        return null;
    }

    const tier = enemyTier(foe.level);

    return {
        berserk_heavy_windup: {
            name: 'berserk_heavy_windup',
            bleedMultiplier: 2,
            extraDebuffStacks: 1
        },

        spiked_carapace: {
            name: 'spiked_carapace',
            defenseBonus: 6 * tier,
            reflectsMeleeWeasel: true,
            reflectsQtikDamage: true
        },

        sweeping_cleave: {
            name: 'sweeping_cleave',
            destroysMeleeWeasel: true,
            tansySplashPercent: 10
        },

        aether_drain: {
            name: 'aether_drain',
            healPerHit: 10 * tier
        },
        call_reinforcements: {
            name: 'call_reinforcements'
        }

    }[foe.nextTelegraph] || null;
}

function materializeBossReinforcements(state) {
    const encounter = state.encounter;

    const bosses = encounter.foes.filter(
        foe =>
            foe.hp > 0 &&
            foe.role === 'boss' &&
            foe.nextTelegraph === 'call_reinforcements' &&
            foe.reinforcementsCalled !== true
    );

    if (bosses.length === 0) {
        return [];
    }

    // A standalone Boss becomes a declared roster once reinforcements
    // arrive. Its locked treasure source is unchanged.
    if (encounter.type === 'boss') {
        encounter.type = 'declared';
        encounter.rewards.kind = 'declared';
    }

    const added = [];
    const ordinaryRoles = [
        'brute',
        'archer',
        'mender',
        'hexer',
        'buffer'
    ];
    const zoneLevels = zoneMobLevels(
        encounter.zone,
        zoneBaseLevel(state, encounter.zone)
    );

    for (const boss of bosses) {
        const count = roll(state, 3);
        const bossAdded = [];

        for (let index = 0; index < count; index++) {
            const role =
                ordinaryRoles[
                    roll(state, ordinaryRoles.length) - 1
                ];

            const level =
                zoneLevels[
                    roll(state, zoneLevels.length) - 1
                ];

            const id =
                `${encounter.id}-${boss.id}-reinforcement-` +
                `${index + 1}`;

            assert(
                !encounter.foes.some(
                    foe => foe.id === id
                ),
                `Reinforcement ID already exists: ${id}`
            );

            const foe = createFoe({
                id,
                level,
                role
            });

            encounter.foes.push(foe);
            added.push(foe);
            bossAdded.push(foe.id);
        }

        boss.reinforcementsCalled = true;
        boss.nextTelegraph = null;

        encounter.reinforcementLog ||= [];
        encounter.reinforcementLog.push({
            bossId: boss.id,
            foeIds: bossAdded
        });
    }

    return added;
}
/*
 * Persistent outdoor Elite. The regional location owns the initial
 * encounter blueprint, just as an instance room owns its encounter.
 *
 * Avoiding, fleeing or dying permits a later retry. Victory clears the
 * location permanently. Combat rewards still use the ordinary engine.
 */
function restoreOrCreateOutdoorElite(state, node) {
    assert(
        node?.kind === 'wild',
        'Outdoor Elite requires a wilderness location'
    );

    assert(
        node.seededEvent === 'outdoor_elite' ||
        node.outdoorElite,
        'This location has no outdoor Elite'
    );

    assert(
        state.currentLocationId === node.id &&
        !state.currentJourney &&
        !state.activeInstanceId,
        'Reach the outdoor Elite location first'
    );

    assert(
        !hasLiveEncounter(state),
        'Resolve the current encounter first'
    );

    const saved = node.outdoorElite;

    assert(
        saved?.status !== 'cleared',
        'The outdoor Elite has already been defeated'
    );

    if (saved?.encounterBlueprint) {
        const blueprint = saved.encounterBlueprint;

        assert(
            blueprint.outdoorNodeId === node.id &&
            blueprint.id === saved.encounterId &&
            blueprint.zone === state.zone,
            'Outdoor Elite blueprint does not match its location'
        );

        state.encounter = clone(blueprint);
        state.encounter.status = 'spotted';

        return state.encounter;
    }

    const encounterId = `outdoor-elite-${node.id}`;

    const spawned = spawnEncounter({
        state,
        zone: state.zone,
        encounterType: 'elite',
        encounterId
    });

    state.rngState = spawned.state.rngState;
    state.encounter = spawned.encounter;

    state.encounter.status = 'spotted';
    state.encounter.outdoorNodeId = node.id;

    node.outdoorElite = {
        status: 'unresolved',
        encounterId,
        encounterBlueprint: clone(state.encounter)
    };

    node.featureNote = 'Outdoor Elite';

    return state.encounter;
}

function markOutdoorEliteCleared(state) {
    const encounter = state.encounter;

    if (
        encounter?.status !== 'cleared' ||
        !encounter.outdoorNodeId
    ) {
        return false;
    }

    const node =
        state.world?.zones?.[encounter.zone]
            ?.regionMap?.nodes?.[encounter.outdoorNodeId];

    assert(
        node?.outdoorElite?.encounterId === encounter.id,
        'Outdoor Elite victory does not match its saved location'
    );

    node.outdoorElite.status = 'cleared';
    node.outdoorElite.clearedEncounterId = encounter.id;
    node.featureNote = 'Outdoor Elite defeated';

    return true;
}

function spawnLinkedQuestEncounter(state, questId) {
    assert(
        typeof questId === 'string' && questId.length > 0,
        'Linked-threat spawn requires an explicit questId'
    );

    const quest = findQuestById(state, questId);
    const gate = quest?.currentGate;

    assert(
        quest?.status === 'in_progress' &&
        ['defeat_elite', 'rescue_person']
            .includes(quest.structureV2?.family) &&
        gate?.trigger === 'linked_combat',
        `Quest ${questId} has no V2 linked-combat gate to spawn`
    );

    assert(
        typeof quest.targetId === 'string' &&
        gate.linkedTargetId === quest.targetId,
        'Linked-combat gate has no matching authored target'
    );

    assert(
        quest.terminalThreat?.resolved !== true,
        'Linked quest threat has already been defeated'
    );

    assert(
        !['active', 'spotted'].includes(state.encounter?.status),
        'Resolve or avoid the current encounter before spawning the quest threat'
    );

    /*
     * Linked overland threats retain the original encounter across
     * retries. Rerolling a Boss passive by fleeing would undermine
     * preparation and make repeated discovery inconsistent.
     */
    const blueprint = quest.terminalThreat?.encounterBlueprint;

    if (blueprint && !quest.instanceId) {
        assert(
            blueprint.questTerminal?.questId === quest.id &&
            blueprint.questTerminal?.targetId === quest.targetId &&
            blueprint.zone === state.zone,
            'Saved linked encounter does not match its quest'
        );

        const nextState = clone(state);
        const activeQuest = findQuestById(nextState, quest.id);

        nextState.encounter = clone(blueprint);
        nextState.encounter.status = 'spotted';

        activeQuest.terminalThreat.revealed = true;
        activeQuest.terminalThreat.encounterId =
            nextState.encounter.id;

        return {
            state: nextState,
            encounter: nextState.encounter
        };
    }

    const spawned = spawnEncounter({
        state,
        questId: quest.id,
        encounterType: 'quest_terminal',
        encounterId: `quest-terminal-${quest.id}`
    });

    const nextState = spawned.state;
    const encounter = nextState.encounter;
    const activeQuest = findQuestById(nextState, quest.id);

    encounter.status = 'spotted';
    encounter.questTerminal ||= {
        questId: activeQuest.id,
        kind: encounter.type,
        zone: encounter.zone
    };
    encounter.questTerminal.targetId = activeQuest.targetId;

    activeQuest.terminalThreat.revealed = true;
    activeQuest.terminalThreat.resolved = false;
    activeQuest.terminalThreat.encounterId = encounter.id;
    activeQuest.terminalThreat.targetId = activeQuest.targetId;

    if (activeQuest.seed?.terminalThreat) {
        activeQuest.seed.terminalThreat.encounterId = encounter.id;
    }

    if (!activeQuest.instanceId) {
        activeQuest.terminalThreat.encounterBlueprint =
            clone(encounter);
    }

    return {
        state: nextState,
        encounter
    };
}

function completeLinkedCombatQuestGate(state) {
    const encounter = state.encounter;

    if (
        !encounter?.questTerminal ||
        encounter.status !== 'cleared'
    ) {
        return null;
    }

    const questId = encounter.questTerminal.questId;
    const quest = findQuestById(state, questId);
    const gate = quest?.currentGate;

    if (!quest || quest.status !== 'in_progress') {
        return null;
    }

    assert(
        gate?.trigger === 'linked_combat' &&
        encounter.questTerminal.targetId === gate.linkedTargetId &&
        gate.linkedTargetId === quest.targetId &&
        quest.terminalThreat?.resolved === true,
        'Cleared linked encounter does not match its quest gate'
    );

    const previousSelectionId = state.activeQuest?.id || null;
    const evidence =
        `Defeated the linked quest target at ` +
        `${state.places?.[quest.destinationId]?.label ||
            quest.destinationId}.`;

       /*
     * The encounter's locked quest ID owns progression. Do not change
     * activeQuest merely to complete its combat gate. Keep the encounter
     * in place for resolveTurn.
     */
    const progression = gate.step < quest.gates

        ? resolveQuestAction({
            state,
            questId,
            action: 'clear_gate',
            objectiveCompleted: true,
            completionEvidence: evidence
        })
        : resolveQuestAction({
            state,
            questId,
            action: 'resolve_objective',
            objectiveCompleted: true,
            objectiveRoute: 'combat',
            completionEvidence: evidence
        });

    /*
     * Read the progressed quest from the returned state first. Looking it
     * up in state while activeQuest still points to the pre-fight object
     * would let ensureQuestJournal overwrite the new journal entry.
     */
    const updatedQuest = findQuestById(
        progression.state,
        questId
    );

    assert(
        updatedQuest,
        `Linked combat lost quest ${questId}`
    );

    state.world = progression.state.world;
    state.quests = progression.state.quests;
    state.leads = progression.state.leads;
    state.inventory = progression.state.inventory;
    state.reputation = progression.state.reputation;
    state.pendingQuestCompletions = progression.state.pendingQuestCompletions;

    /*
     * resolveTurn retains a reference to state.crew. Update that object
     * rather than replacing it, so its final stats and victory receipt
     * see the System-paid quest XP and silver.
     */
    Object.assign(state.crew, progression.state.crew);

    // Remove the stale selection before consulting the copied journal.
    state.activeQuest = null;
    state.activeQuest = previousSelectionId
        ? findQuestById(state, previousSelectionId)
        : null;

    return {
        questId,
        completed: progression.completedGate || clone(gate),
        next: progression.nextGate || null,
        objectiveSecured:
            Boolean(updatedQuest.objectiveResolution),
        questCompletion: progression.questCompletion || null
    };
}

/*
 * Preserve story-useful combat facts without damage, HP, regeneration,
 * or roll values. The GM can dramatize these beats later, but cannot
 * change which actions landed or which foes were defeated.
 */
function combatNarrativeTurn(
    encounter,
    actions,
    exchanges,
    kills,
    itemUse = {},
    turnEffects = []
) {

    const labels = narrativeFoeLabels(encounter.foes);
    const foeName = id => labels.get(id) || 'an opponent';

    const actionLabels = {
        fire_melee: 'Ice Melee',
        bodyguard: 'Bodyguard',
        stun: 'Stun',
        ice_patch: 'Ice Patch',
        drink: 'Drink',
        visor: 'Visor',
        vitals: 'Vitals',
        overrun: 'Overrun',
        recall: 'Recall',
        surge: 'Surge',
        raise_shadow: 'Raise Shadow',
        unfuse_shadow: 'Unfuse Shadow'
    };

    const formatAction = (owner, action) => {
        const label = actionLabels[action] || action;
        if (action === 'drink' && itemUse?.[owner]?.itemName) {
            return `${label} (${itemUse[owner].itemName})`;
        }
        if (owner === 'tansy' && (action === 'raise_shadow' || action === 'unfuse_shadow') && actions.shadowId) {
            const typeKey = String(actions.shadowId).replace(/^shadow-/, '');
            const shadowName = SHADOW_TYPE_LABELS[typeKey] || actions.shadowId;
            return `${label} (${shadowName})`;
        }
        return label;
    };

    const hitSet = new Set();
    const killedOrder = [...new Set((kills || []).map(kill => foeName(kill.id)))];
    const notes = new Set();
    const openingNotes = [];
    const closingNotes = [];

    for (const te of turnEffects || []) {
        let m;
        if ((m = /^Stun cancelled (.+)$/.exec(te))) {
            openingNotes.push(`Stun cancelled ${m[1]}`);
        } else if (te.startsWith('Boss reinforcements arrived:')) {
            openingNotes.push('Enemy reinforcements arrived');
        } else if ((m = /^Summoned (.+?);/.exec(te))) {
            openingNotes.push(`Raised ${m[1]}`);
        } else if ((m = /^Unfused (.+?);/.exec(te))) {
            openingNotes.push(`Unfused ${m[1]}`);
        } else if ((m = /^Swarm Momentum reformed (\d+)/.exec(te))) {
            const n = Number(m[1]);
            closingNotes.push(`Swarm Momentum reformed ${n} ${n === 1 ? 'weasel' : 'weasels'}`);
        } else if (te.startsWith('Shadow-Mender cleansed')) {
            closingNotes.push('Shadow-Mender cleansed an affliction');
        }
    }

    let enemyMisses = 0;
    let frontlineHits = 0;
    let backlineHits = 0;
    let describedBackline = false;
    let weaselsLost = 0;
    let weaselCause = null;

    for (const exchange of exchanges || []) {
        for (const hit of exchange.hits || []) {
            if (labels.has(hit.id)) hitSet.add(labels.get(hit.id));
        }
        if (exchange.enemyMiss === true) enemyMisses += 1;
        if (exchange.frontlineDamage > 0) frontlineHits += 1;
        if (exchange.backlineDamage > 0) backlineHits += 1;

        for (const effect of exchange.effects || []) {
            let m;
            if ((m = /^(.+) destroyed 1 melee weasel$/.exec(effect))) {
                weaselsLost += 1;
                weaselCause ||= m[1];
            } else if (effect.startsWith('Ice Patch knocked down')) {
                notes.add('Ice Patch knocked down every foe on the opening exchange');
            } else if (effect.startsWith('Permafrost Seal suppressed')) {
                notes.add('Permafrost Seal blunted an enemy surge on the ice');
            } else if ((m = /^(\S+) lost its Ex1 response to Stun$/.exec(effect))) {
                notes.add(`Stun disrupted ${foeName(m[1])}`);
            } else if ((m = /^(\S+) intercepted Stun with Guard/.exec(effect))) {
                notes.add(`${foeName(m[1])} intercepted Stun with Guard`);
            } else if ((m = /^(\S+) intercepted with Guard$/.exec(effect))) {
                notes.add(`${foeName(m[1])} intercepted with Guard`);
            } else if (effect.startsWith('Brute Guard halved AoE')) {
                notes.add('Bruiser Guard blunted AoE on the backline');
            } else if ((m = /^Visor disrupted (\S+?)(?:'s\b|\s|$)/.exec(effect))) {
                notes.add(`Visor disrupted ${foeName(m[1])}`);
            } else if (effect.startsWith('Target exposed')) {
                notes.add('Visor exposed a weak point');
            } else if (effect.startsWith('Umbral Ward sacrificed')) {
                notes.add('a Shadow-Weasel dove in front of a blow aimed at Tansy (Umbral Ward)');
            } else if ((m = /^Thorns Ward reflected .* to (\S+)$/.exec(effect))) {
                notes.add(`Thorns Ward reflected damage onto ${foeName(m[1])}`);
            } else if (effect.startsWith('Spiked Carapace reflected')) {
                notes.add("Spiked Carapace reflected damage onto Q'tik");
            } else if (effect.startsWith('Bodyguard blocked Sweeping Cleave')) {
                notes.add("Q'tik shielded Tansy from Sweeping Cleave");
            } else if (effect.startsWith('Sweeping Cleave dealt')) {
                describedBackline = true;
                notes.add("Sweeping Cleave splashed Tansy's Shadow-Veil");
            } else if ((m = /^(\S+) Aether-Drain restored/.exec(effect))) {
                notes.add(`${foeName(m[1])} siphoned health with Aether-Drain`);
            } else if ((m = /^Bodyguard intercepted (\S+)'s shot/.exec(effect))) {
                notes.add(`Q'tik intercepted ${foeName(m[1])}'s shot on Tansy`);
            } else if ((m = /^Bodyguard split (\S+)'s shot/.exec(effect))) {
                describedBackline = true;
                notes.add(`Q'tik split ${foeName(m[1])}'s shot (grazing Tansy's Shadow-Veil)`);
            } else if ((m = /^(\S+) dealt \d+ damage to Tansy$/.exec(effect))) {
                describedBackline = true;
                notes.add(`${foeName(m[1])} struck Tansy's Shadow-Veil`);
            } else if ((m = /^(\S+) struck unshielded Tansy/.exec(effect))) {
                describedBackline = true;
                notes.add(`${foeName(m[1])} struck unshielded Tansy`);
            } else if ((m = /^(\S+) healed (\S+) for \d+$/.exec(effect))) {
                notes.add(`${foeName(m[1])} mended ${foeName(m[2])}`);
            } else if ((m = /^(\S+) added \d+ hex stack/.exec(effect))) {
                notes.add(`${foeName(m[1])} afflicted the crew`);
            } else if ((m = /^(\S+) activated \+\d+ Pack DEF$/.exec(effect))) {
                notes.add(`${foeName(m[1])} bolstered the pack's defenses`);
            } else if ((m = /^Shadow-Mender drained \d+ HP from (\S+) and healed (Q'tik|Tansy)/.exec(effect))) {
                notes.add(`Shadow-Mender drained ${foeName(m[1])} to mend ${m[2]}`);
            } else if ((m = /^Shadow-Mender drained \d+ HP from (\S+)$/.exec(effect))) {
                notes.add(`Shadow-Mender drained ${foeName(m[1])}`);
            } else if (effect.startsWith('Shadow-Warder') && effect.includes('sacrificed itself')) {
                describedBackline = true;
                notes.add('Shadow-Warder sacrificed itself to save Tansy from a lethal blow');
            } else if (effect === 'Telegraphs multiplied Base Bleed') {
                notes.add("Berserk / Heavy Wind-Up slammed Q'tik with doubled force");
            } else if ((m = /^(\S+) (armor_sunder|grave_chill|withering_lethargy|serrated_bleed) stack \d+$/.exec(effect))) {
                const passiveNames = {
                    armor_sunder: 'Armor Sunder',
                    grave_chill: 'Grave Rot',
                    withering_lethargy: 'Withering Lethargy',
                    serrated_bleed: 'Serrated Bleed'
                };
                notes.add(`${foeName(m[1])} inflicted ${passiveNames[m[2]] || m[2]}`);
            } else if (effect.startsWith('Negative regeneration dealt')) {
                notes.add("Grave Rot dealt necrotic damage to Q'tik");
            } else if (effect.startsWith('Cleansing immunity blocked')) {
                notes.add('Cleansing Tonic blocked enemy afflictions');
            }
        }
    }

    const parts = [...openingNotes];
    const woundedOnly = [...hitSet].filter(name => !killedOrder.includes(name));

    if (actions.flee === true) {
        parts.push('Attempted to flee but failed');
    } else if (killedOrder.length > 0 && woundedOnly.length > 0) {
        parts.push(`Defeated ${killedOrder.join(', ')}; also struck ${woundedOnly.join(', ')}`);
    } else if (killedOrder.length > 0) {
        parts.push(`Defeated ${killedOrder.join(', ')}`);
    } else if (woundedOnly.length > 0) {
        parts.push(`Struck ${woundedOnly.join(', ')}`);
    }

    for (const note of notes) parts.push(note);

    if (weaselsLost > 0) {
        parts.push(
            `${weaselCause || 'Enemy cleave'} destroyed ${weaselsLost} melee ${weaselsLost === 1 ? 'weasel' : 'weasels'}`
        );
    }
    if (enemyMisses > 0) {
        if (actions.qtik === 'ice_patch') {
            parts.push(
                enemyMisses >= (exchanges?.length || 1)
                    ? 'Ice Patch sent every enemy attack slipping wide'
                    : 'Ice Patch caused an enemy attack to slip wide'
            );
        } else {
            parts.push(
                enemyMisses >= (exchanges?.length || 1)
                    ? 'evaded all enemy attacks'
                    : 'evaded an attack'
            );
        }
    }

    if (frontlineHits > 0) {
        parts.push(frontlineHits === 1 ? "Q'tik took a hit" : "Q'tik absorbed enemy blows");
    }
    if (backlineHits > 0 && !describedBackline) {
        parts.push("Tansy's Shadow-Veil absorbed a hit");
    }
    for (const note of closingNotes) parts.push(note);

    const summary = parts.length > 0 ? `${parts.join('; ')}.` : 'Exchanged blows.';

    return {
        turn: encounter.turn,
        actions: actions.flee === true
            ? { flee: true }
            : {
                qtik: actions.qtik ? formatAction('qtik', actions.qtik) : 'Down (0 HP)',
                tansy: actions.tansy ? formatAction('tansy', actions.tansy) : 'Down (0 HP)',
                target: null

            },
        summary
    };
}

/*
 * Death and respawn are different transitions. Record the first death
 * immediately, including one shared XP penalty, but leave the fallen
 * protagonist at 0 HP until combat ends. A second death in this
 * encounter never charges XP again.
 */
function recordEncounterCasualties(state) {
    const encounter = state.encounter;
    const fallen = ['qtik', 'tansy'].filter(
        owner => state.crew[owner].hp === 0
    );

    if (!fallen.length) return null;

    if (!encounter.casualties) {
        const threshold = nextXp(state.crew.level);
        const requestedPenalty = Math.floor(threshold / 10);
        const xpLost = Math.min(state.crew.xp, requestedPenalty);

        state.crew.xp -= xpLost;
        encounter.casualties = {
            fallen: [],
            requestedPenalty,
            xpLost,
            respawned: false
        };
    }

    for (const owner of fallen) {
        if (!encounter.casualties.fallen.includes(owner)) {
            encounter.casualties.fallen.push(owner);
        }
    }

    return encounter.casualties;
}

function finishEncounterRespawns(state, totalDefeat = false) {
    const casualties = state.encounter.casualties;
    if (!casualties || casualties.respawned) return null;

    const stats = derived(state.crew);

    for (const owner of casualties.fallen) {
        state.crew[owner].hp = owner === 'qtik'
            ? stats.qtikMaxHp
            : stats.tansyMaxHp;
    }

    casualties.respawned = true;

    if (totalDefeat) {
        const settlement = savedPrimarySettlement(
            state,
            state.zone
        );
        
        state.currentJourney = null;
        state.activeInstanceId = null;

        for (const instance of Object.values(
            state.instances || {}
        )) {
            if (instance.currentRoomId !== null) {
                instance.currentRoomId = null;
            }
        }

        // Respawning establishes physical presence in town, even if
        // defeat occurred before the first settlement visit. This is
        // geographical arrival only, not successful quest escort.
        applyArrivalLocation(state, settlement.locationId, {});
        delete state.curioBriefedForVisit;

        state.encounter.status = 'dead';
        state.encounter.deathResolved = true;
        state.encounter.rewards.resolved = true;

    }

    return {
        fallen: [...casualties.fallen],
        xpLost: casualties.xpLost,
        respawned: true,
        totalDefeat,
        respawnSettlementId: totalDefeat
            ? savedPrimarySettlement(state, state.zone).id
            : null
    };
}

function resolveTurn({ state, actions, rolls }) {
    const s = clone(state);
    s.inventory ||= {};
    s.inventory.bagReserves ||= [];
    s.inventory.activeTradeListings ||= [];

    const initial = validate(s);
    const c = s.crew;
    const encounter = s.encounter;

    assert(
        encounter.status === 'active',
        `Combat turn requires an active encounter; current status is ${encounter.status}`
    );
    assert(actions && typeof actions === 'object', 'Turn actions are required');

    const fleeing = actions.flee === true;
    const qtikDownAtStart = c.qtik.hp === 0;
    const tansyDownAtStart = c.tansy.hp === 0;
    const soloAtStart = qtikDownAtStart || tansyDownAtStart;
    assert(!(qtikDownAtStart && tansyDownAtStart), 'Both protagonists have fallen; combat must end');

    if (fleeing) {
        assert(
            actions.qtik === undefined && actions.tansy === undefined && actions.target === undefined,
            'Flee cannot be combined with combat actions'
        );
    } else {
        if (qtikDownAtStart) {
            assert(actions.qtik === undefined || actions.qtik === null, "Q'tik is down and cannot act");
        } else {
            assert(
                ['fire_melee', 'bodyguard', 'stun', 'ice_patch', 'drink'].includes(actions.qtik),
                `Unsupported Q'tik action: ${actions.qtik}`
            );
        }

        if (tansyDownAtStart) {
            assert(actions.tansy === undefined || actions.tansy === null, 'Tansy is down and cannot act');
        } else {
            assert(
                ['visor', 'vitals', 'overrun', 'recall', 'surge', 'drink', 'raise_shadow', 'unfuse_shadow'].includes(actions.tansy),
                `Unsupported Tansy action: ${actions.tansy}`
            );
        }
        assert(typeof actions.target === 'string', 'A combat target is required');
        assert(live(s).some(foe => foe.id === actions.target), `Target ${actions.target} is not alive`);
    }

    assert(live(s).length > 0, 'No living foes');

    let fleeRoll = null, fleeBonus = null, fleeTotal = null;
    if (fleeing) {
        const stats = derived(c);
        fleeRoll = roll(s, 6);
        fleeBonus = Math.min(3, Math.floor(stats.luk / 5));
        fleeTotal = fleeRoll + fleeBonus;
        encounter.fleeAttempts = Number(encounter.fleeAttempts || 0) + 1;

        if (fleeTotal >= 6) {
            encounter.status = 'fled';
            encounter.fledOnAttempt = encounter.fleeAttempts;
            const death = finishEncounterRespawns(s);
            return {
                ok: true,
                turn: encounter.turn,
                action: 'flee',
                death,
                flee: { roll: fleeRoll, lukBonus: fleeBonus, total: fleeTotal, threshold: 6, success: true },
                exchanges: [],
                turnEffects: ['Flee succeeded'],
                rewards: { xp: 0, silver: 0, loot: [], applied: false, resolved: false },
                state: s,
                derived: stats
            };
        }
    }

    const crewStats = {
        atk: Number(initial.atk),
        def: Number(initial.def),
        luk: Number(initial.luk),
        qtikMaxHp: Number(initial.qtikMaxHp),
        tansyMaxHp: Number(initial.tansyMaxHp),
        regen: Number(initial.regen)
    };
    for (const [name, value] of Object.entries(crewStats)) {
        assert(Number.isFinite(value), `Derived crew stat ${name} is not finite`);
    }

    const maxWeasels = 3 + Math.floor(c.level / 2);
    c.weasels.max = maxWeasels;

    const initialShadows = shadowMechanics(c);
    const baseAndGearAttack = crewStats.atk - 2 * state.crew.weasels.active - initialShadows.attack;
    // Vitals empowers loose Shadow-Weasels and Shadow-Archers.
    const summonDamageMultiplier = actions.tansy === 'vitals' ? 2 : 1;

    function activeDamageShadowAttack(shadows) {
        // Recall withdraws loose melee summons only.
        // Fused Shadows retain their ordinary contributions.
        return (shadows.attack - shadows.archerAttack) +
            shadows.archerAttack * summonDamageMultiplier;
    }

    function looseWeaselAttack() {
        return actions.tansy === 'recall' ? 0 : 2 * c.weasels.active * summonDamageMultiplier;
    }

    const maxStuns = qtikMaxStunCharges(c.level);
    const maxIcePatches = qtikMaxIcePatchCharges(c);
    encounter.used ||= { stun: false, stunCount: 0, icePatch: false, icePatchCount: 0, surge: false };
    encounter.used.surge ??= false;
    encounter.used.stunCount = Number.isInteger(encounter.used.stunCount)
        ? encounter.used.stunCount
        : (encounter.used.stun ? 1 : 0);
    encounter.used.icePatchCount = Number.isInteger(encounter.used.icePatchCount)
        ? encounter.used.icePatchCount
        : (encounter.used.icePatch ? 1 : 0);
    encounter.hexStacks ||= {};
    encounter.trinketFeats ||= {};
    encounter.combatFeats ||= {};
    if (fleeing || actions.qtik !== 'bodyguard') {
        encounter.combatFeats.nonBodyguardQtik = true;
    } else {
        encounter.combatFeats.usedBodyguard = true;
    }
    // Retire any unspent Exposed bonus from older encounters.
    delete encounter.exposed;
    let eliteBossFoes = live(s).filter(foe => ['elite', 'boss'].includes(foe.role));

    encounter.turn = Number(encounter.turn || 0) + 1;
    encounter.shadowWarderSacrificeUsed ||= [];
    assert(Array.isArray(encounter.shadowWarderSacrificeUsed), 'Shadow-Warder sacrifice history must be an array');

    const turnEffects = [];
    const itemUse = {};
    const vitalityEvents = [];
    const defenseEvents = [];
    const afflictionEvents = [];

    // Presentation-only combat ledger. Never consume RNG or modify
    // combatants while recording tactical decisions.
    const tacticalEvents = [];
    const startingHealth = {
        qtik: c.qtik.hp,
        tansy: c.tansy.hp,
        foes: Object.fromEntries(
            encounter.foes.map(foe => [foe.id, foe.hp])
        )
    };

    function recordTactic(exchange, type, details = {}) {
        tacticalEvents.push({ exchange, type, ...details });
    }

    function recordAffliction(exchange, foe, type, action, before, after) {
        const tier = enemyTier(foe.level);
        const unit = type === 'serrated_bleed' ? tier : 2 * tier;

        afflictionEvents.push({
            exchange,
            source: foe.id,
            type,
            action,
            before,
            after,
            penalty: after * unit
        });
    }

    function recordVitality(exchange, owner, source, before, after) {
        if (before === after) return;
        vitalityEvents.push({
            exchange, owner, source,
            kind: after > before ? 'healing' : 'damage',
            amount: Math.abs(after - before),
            hpBefore: before,
            hpAfter: after
        });
    }

    function recordPrevention(exchange, owner, source, amount) {
        if (amount > 0) {
            vitalityEvents.push({
                exchange, owner, source,
                kind: 'prevention', amount
            });
        }
    }

    const tape = checkTape(s);

    if (fleeing) {
        tape.flee = { roll: fleeRoll, lukBonus: fleeBonus, total: fleeTotal, threshold: 6, success: false };
    }

    const declaredStunTarget = actions.qtik === 'stun' ? live(s).find(foe => foe.id === actions.target) : null;
    const guardingBrute = live(s).find(foe => foe.role === 'brute');
    const stunTargetId =
        declaredStunTarget &&
        declaredStunTarget.role !== 'brute' &&
        guardingBrute &&
        tape.enemy[0] > 1 &&
        actions.tansy !== 'visor' &&
        actions.tansy !== 'overrun'
            ? guardingBrute.id
            : declaredStunTarget?.id || null;

    let activeTelegraphs = eliteBossFoes.map(foe => ({ foe, effect: telegraphEffects(foe) }));

    if (actions.qtik === 'stun') {
        assert(
            encounter.used.stunCount < maxStuns,
            maxStuns > 1
                ? `Stun has already been used ${maxStuns} times this fight`
                : 'Stun has already been used this fight'
        );
        encounter.used.stunCount += 1;
        encounter.used.stun = encounter.used.stunCount >= maxStuns;
        const stunned = encounter.foes.find(foe => foe.id === stunTargetId);
        if (stunned) {
            recordTactic(0, 'stun', {
                target: stunned.id,
                intended: actions.target,
                intercepted: stunned.id !== actions.target,
                reduction: 4 * enemyTier(stunned.level),
                disablesGuard: stunned.role === 'brute'
            });
        }

        const stunnedEliteBoss = eliteBossFoes.find(foe => foe.id === stunTargetId);
        if (stunnedEliteBoss?.nextTelegraph) {
            turnEffects.push(`Stun cancelled ${telegraphLabel(stunnedEliteBoss.nextTelegraph)}`);
            // Keep the cancelled telegraph as the anti-repeat reference for next roll.
            stunnedEliteBoss.lastCancelledTelegraph = stunnedEliteBoss.nextTelegraph;
            stunnedEliteBoss.nextTelegraph = null;
            activeTelegraphs.filter(e => e.foe.id === stunnedEliteBoss.id).forEach(e => { e.effect = null; });
        }
    }

    // Boss Call Reinforcements resolves only after the crew's chance to Stun.
    const reinforcements = materializeBossReinforcements(s);
    for (const foe of reinforcements) {
        startingHealth.foes[foe.id] = foe.hp;
    }
    if (reinforcements.length > 0) {
        turnEffects.push(`Boss reinforcements arrived: ${reinforcements.map(foe => foe.id).join(', ')}`);
        eliteBossFoes = live(s).filter(foe => ['elite', 'boss'].includes(foe.role));
        activeTelegraphs = eliteBossFoes.map(foe => ({ foe, effect: telegraphEffects(foe) }));
    }

    if (actions.qtik === 'ice_patch') {
        assert(
            encounter.used.icePatchCount < maxIcePatches,
            maxIcePatches > 1
                ? `Ice Patch has already been used ${maxIcePatches} times this fight`
                : 'Ice Patch has already been used this fight'
        );
        encounter.used.icePatchCount += 1;
        encounter.used.icePatch = encounter.used.icePatchCount >= maxIcePatches;
        if (encounter.used.icePatchCount >= 2 && equippedTrinket(c, 'qtik')?.trinket?.id === 'permafrost_seal') {
            encounter.trinketFeats.doubleIcePatch = true;
        }
    }

    assert(
        !(actions.qtik === 'drink' && actions.qtikItem === 'cleansing_tonic' &&
          actions.tansy === 'drink' && actions.tansyItem === 'cleansing_tonic'),
        'One cleansing tonic protects the whole crew for this turn; choose a different action or potion for the other character'
    );

    if (actions.qtik === 'drink') {
        assert(typeof actions.qtikItem === 'string', "Q'tik drink action requires actions.qtikItem");
        itemUse.qtik = applyConsumableItem(s, actions.qtikItem, 'qtik');
    }
    if (actions.tansy === 'drink') {
        assert(typeof actions.tansyItem === 'string', 'Tansy drink action requires actions.tansyItem');
        itemUse.tansy = applyConsumableItem(s, actions.tansyItem, 'tansy');
    }

    for (const [owner, use] of Object.entries(itemUse)) {
        if (use.effect === 'heal') {
            recordVitality(0, owner, 'potion', use.hp - use.healed, use.hp);
        }

        if (use.effect === 'cleanse') {
            for (const removed of use.cleansed || []) {
                const foe = encounter.foes.find(f => f.id === removed.id);
                if (foe) {
                    recordAffliction(
                        0, foe, removed.type, 'tonic', removed.stacks, 0
                    );
                }
            }
            afflictionEvents.push({
                exchange: 0,
                action: 'immunity',
                owner,
                stacksRemoved: use.stacksRemoved
            });
        }
    }

    if (actions.tansy === 'raise_shadow') {
        assert(typeof actions.shadowId === 'string', 'Raise Shadow requires actions.shadowId');
        const activation = resolveShadowDeckAction({
            action: 'activate',
            shadowId: actions.shadowId,
            count: actions.count,
            state: s
        });
        c.weasels = activation.state.crew.weasels;
        c.shadows = activation.state.crew.shadows;
        turnEffects.push(
            `Summoned ${SHADOW_TYPE_LABELS[activation.shadow.type] || actions.shadowId}; ` +
            `fused ${activation.weaselsFused} loose weasel(s)`
        );
    }
    if (actions.tansy === 'unfuse_shadow') {
        assert(typeof actions.shadowId === 'string', 'Unfuse Shadow requires actions.shadowId');
        const deactivation = resolveShadowDeckAction({
            action: 'deactivate',
            shadowId: actions.shadowId,
            count: actions.count ?? 1,
            state: s
        });
        c.weasels = deactivation.state.crew.weasels;
        c.shadows = deactivation.state.crew.shadows;
        turnEffects.push(
            `Unfused ${SHADOW_TYPE_LABELS[deactivation.shadow.type] || actions.shadowId}; ` +
            `restored ${deactivation.weaselsRefunded} loose weasel(s)`
        );
    }

    if (actions.tansy === 'surge') {
        assert(!encounter.used.surge, 'Surge has already been used this fight');
        encounter.used.surge = true;
        const looseCapacity = Math.max(0, maxWeasels - shadowMechanics(c).slots);
        if (looseCapacity - Number(c.weasels.active || 0) >= 3) {
            encounter.combatFeats.fullSwarm = true;
        }
        c.weasels.active = looseCapacity;
    }

    const logs = [];
    const kills = [];
    const startingCount = live(s).length;
    let weaselsDestroyed = 0;

    /*
     * Clean Sweep evidence. Specialists defeated count only while no
     * specialist has successfully performed its role action this
     * encounter. The first such action permanently breaks eligibility.
     * Kill sources are credited in chronological order: the player
     * strike, then Thorns Ward, then the Shadow-Mender drain.
     */
    encounter.cleanSweepCounted ||= [];
    encounter.cleanSweepDefeats = Number(encounter.cleanSweepDefeats || 0);
    encounter.cleanSweepBroken = encounter.cleanSweepBroken === true;

    function countCleanSweepDefeats() {
        for (const kill of kills) {
            if (!SPECIALIST_ROLES.includes(kill.role)) continue;
            if (encounter.cleanSweepCounted.includes(kill.id)) continue;

            encounter.cleanSweepCounted.push(kill.id);

            if (encounter.cleanSweepBroken) continue;

            encounter.cleanSweepDefeats += 1;

            if (encounter.cleanSweepDefeats >= 3) {
                encounter.combatFeats.cleanSweep = true;
            }
        }
    }


    // Stable sorting preserves encounter order for ties.
    const lowestHpFoe = () => [...live(s)].sort((a, b) => a.hp - b.hp)[0];
    const currentBuffer = () => live(s).find(foe => foe.id === encounter.bufferId && foe.role === 'buffer');
    const currentHexPenalty = () => Object.entries(encounter.hexStacks).reduce((total, [id, stacks]) => {
        const hexer = live(s).find(foe => foe.id === id && foe.role === 'hexer');
        return total + (hexer ? 2 * enemyTier(hexer.level) * Number(stacks) : 0);
    }, 0);

    const tansyTrinketItem = tansyDownAtStart ? null : equippedTrinket(c, 'tansy');
    const qtikTrinketItem = qtikDownAtStart ? null : equippedTrinket(c, 'qtik');
    const tansyTrinketId = tansyTrinketItem?.trinket?.id || null;
    const qtikTrinketId = qtikTrinketItem?.trinket?.id || null;
    const tansyTrinketPower = tansyTrinketItem
        ? trinketBudget(tansyTrinketItem, crewStats.luk, c.level)
        : 0;
    const qtikTrinketStat = Number(qtikTrinketItem?.stat ?? qtikTrinketItem?.rawStat ?? 0);
    let qtikTrinketTriggered = false;
    let tansyTrinketTriggered = false;

    let visorGuaranteedExchange = null;

    function visorDisrupts(foe, enemyRoll, ex = 1) {
        if (
            actions.tansy !== 'visor' ||
            !foe ||
            foe.id !== actions.target
        ) return false;

        if (visorGuaranteedExchange === null) {
            visorGuaranteedExchange = ex;
        }

        return visorGuaranteedExchange === ex ||
            (enemyRoll >= 2 && enemyRoll <= 4);
    }

    function enemyDefense(foe, isFireTarget = false) {
        const buffer = currentBuffer();
        const bufferBonus = buffer ? 3 * enemyTier(buffer.level) : 0;
        const telegraphBonus = Number(activeTelegraphs.find(e => e.foe.id === foe.id)?.effect?.defenseBonus || 0);
        const stunReduction = actions.qtik === 'stun' && foe.id === stunTargetId ? 4 * enemyTier(foe.level) : 0;
        const fireShred = actions.qtik === 'fire_melee' && isFireTarget ? Math.max(2, 2 * enemyTier(foe.level)) : 0;
        const hexStrip = tansyDownAtStart ? 0 : shadowMechanics(c).hexStrip;
        return Math.max(0, foe.def + bufferBonus + telegraphBonus - stunReduction - fireShred - hexStrip);
    }

    function destroyWeasel(effects, cause) {
        const destroyed = Math.min(c.weasels.active, 1);
        c.weasels.active -= destroyed;
        weaselsDestroyed += destroyed;
        if (destroyed > 0) effects.push(`${cause} destroyed 1 melee weasel`);
    }

    for (
        let ex = 0;
        ex < (fleeing ? 1 : 3) && live(s).length > 0 &&
        (fleeing || soloAtStart ? c.qtik.hp > 0 || c.tansy.hp > 0 : c.qtik.hp > 0 && c.tansy.hp > 0);
        ex++
    ) {
        const p = tape.player[ex];
        const e = tape.enemy[ex];
        const effects = [];

        const patchActive = actions.qtik === 'ice_patch';
        const bodyguardActive = actions.qtik === 'bodyguard';
        const overrunActive = actions.tansy === 'overrun';
        const isAoE = overrunActive;
        // Deterministic CoH Ice Patch: guaranteed mass knockdown on Ex1; normal rolls on Ex2–3.
        const icePatchKnockdown = patchActive && ex === 0;
        const enemyMiss = icePatchKnockdown || e === 1;

        // Knockdown precedes damage, even when the opening attack wipes the pack.
        if (icePatchKnockdown) {
            const knockedSpecialists = live(s).filter(
                foe => ['archer', 'mender', 'hexer', 'buffer'].includes(foe.role)
            ).length;

            recordTactic(ex + 1, 'ice_patch', {

                count: live(s).length,
                specialists: knockedSpecialists,
                brutes: live(s).filter(foe => foe.role === 'brute').length
            });
            effects.push('Ice Patch knocked down all foes on Exchange 1');

        }
        const permafrostSuppressesSix =
            patchActive && ex > 0 && qtikTrinketId === 'permafrost_seal' && e === 6;
        const effE = permafrostSuppressesSix ? 5 : e;
        const stunnedFoeId = ex === 0 ? stunTargetId : null;
        const hexPenalty = currentHexPenalty();

        // Bodyguard or a downed Q'tik forfeits Q'tik's personal attack (2 * level).
        // A downed Tansy forfeits her gear and summons, leaving Q'tik's own base + achievement ATK.
        const raised = shadowMechanics(c);
        const activeShadowAttack = activeDamageShadowAttack(raised);
        const qtikBaseContribution = (bodyguardActive || qtikDownAtStart) ? 2 * c.level : 0;
        const unpenalizedAttack = tansyDownAtStart
            ? (bodyguardActive ? 0 : 2 * c.level + achievementBonuses(c).atk)
            : Math.max(
                0,
                (actions.tansy === 'recall'
                    ? baseAndGearAttack + activeShadowAttack
                    : baseAndGearAttack + looseWeaselAttack() + activeShadowAttack) - qtikBaseContribution
            );

        const effectiveAttack = Math.max(0, unpenalizedAttack - hexPenalty - passiveAttackPenalty(encounter));
        const bodyguardDefenseBonus = bodyguardActive ? Math.max(2, Math.floor(crewStats.def / 3)) : 0;
        const effectiveDefense = Math.max(
            0,
            crewStats.def - hexPenalty - passiveDefensePenalty(encounter) + bodyguardDefenseBonus
        );

        let target = fleeing ? lowestHpFoe() : live(s).find(foe => foe.id === actions.target);
        if (!target) {
            target = lowestHpFoe();
            effects.push(`Retargeted to ${target.id}`);
        }
        if (ex === 0 && stunTargetId && target.id !== stunTargetId) {
            effects.push(`${stunTargetId} intercepted Stun with Guard, leaving ${target.id} open`);
        }

        const brute = live(s).find(foe => foe.role === 'brute' && foe.id !== stunTargetId);
        const anyBrute = brute || live(s).find(foe => foe.role === 'brute');

        const directStrike = !fleeing && !isAoE &&
            !(bodyguardActive && tansyDownAtStart);

        if (directStrike && anyBrute && target.role !== 'brute') {
            const reason = patchActive
                ? 'ice_patch'
                : !brute
                    ? 'stun'
                    : actions.tansy === 'visor'
                        ? 'visor'
                        : enemyMiss
                            ? 'miss'
                            : 'intercept';

            recordTactic(ex + 1, 'guard', {
                source: anyBrute.id,
                target: target.id,
                reason
            });
        }

        if (
            brute && target.role !== 'brute' &&
            !enemyMiss && !patchActive && actions.tansy !== 'visor' && !isAoE
        ) {
            effects.push(`${brute.id} intercepted with Guard`);
            target = brute;
        }

        // Fire bonus ignores ATK debuffs, but still excludes Tansy's gear/summons if she is down.
        const fireAttackBasis = tansyDownAtStart ? unpenalizedAttack : derived(c).atk;
        const fireDamage = actions.qtik === 'fire_melee' ? Math.max(3, Math.floor(fireAttackBasis / 5)) : 0;
        const targetDefense = enemyDefense(target, true);
        const qtikPhysicalDamage = (bodyguardActive || qtikDownAtStart) ? 0 : p === 1 ? 1 : Math.max(1, 2 * c.level - targetDefense + p);
        const qtikPersonalDamage = qtikPhysicalDamage + fireDamage;
        const vitalsBonus = actions.tansy === 'vitals' && p >= 2
            ? Math.min(targetDefense, Math.floor((c.weasels.active + raised.slots) / 2))
            : 0;

        // Visor earns its achievement by bypassing an active Guard
        // (not disabled by Stun or Ice Patch), regardless of enemy d6 roll.
        const visorBypassedGuard = Boolean(
            actions.tansy === 'visor' &&
            brute &&
            !patchActive &&
            SPECIALIST_ROLES.includes(target.role)
        );

        let damage = 0;
        let hits = [];
        if (isAoE && !fleeing) {
            const stompTargets = [...live(s)].sort((a, b) => s.encounter.foes.indexOf(a) - s.encounter.foes.indexOf(b));
            if (patchActive && overrunActive && stompTargets.length >= 5) {
                encounter.combatFeats.stampede = true;
            }
            const aoeFactor = 0.6;
            let totalAttempted = 0;
            let totalApplied = 0;
            let bruteCoverApplied = false;

            /*
             * Overrun is simultaneous within an exchange.
             * Freeze defenses and Cover before removing any opponent.
             * Every living target contributes one locked strike, even
             * if another strike would otherwise kill it through spillover.
             */
            const bruteCoverActive =
                !patchActive &&
                stompTargets.some(foe =>
                    foe.role === 'brute' &&
                    foe.id !== stunTargetId
                );

            const strikes = stompTargets.map(foe => {
                const isPrimary = foe.id === target.id;
                const defense = enemyDefense(foe, isPrimary);
                const baseAoE = Math.max(
                    0,
                    Math.floor((effectiveAttack - defense) * aoeFactor)
                );

                let attempted = p === 1
                    ? Math.max(1, Math.floor(baseAoE / 2))
                    : baseAoE + p;

                if (isPrimary) {
                    attempted += fireDamage;
                    if (p !== 1) {
                        attempted += vitalsBonus;
                    }
                }

                if (bruteCoverActive && foe.role !== 'brute') {
                    attempted = Math.floor(attempted * 0.5);
                    bruteCoverApplied = true;
                }

                attempted = Math.max(1, attempted);

                assert(
                    Number.isFinite(attempted),
                    `Overrun damage is invalid against ${foe.id}`
                );

                totalAttempted += attempted;
                return { foe, attempted };
            });

            const excess = [];

            function applyOverrunHit(foe, amount, sourceId) {
                const applied = Math.min(foe.hp, amount);
                const remaining = amount - applied;

                if (applied <= 0) return remaining;

                foe.hp -= applied;
                totalApplied += applied;

                hits.push({
                    id: foe.id,
                    damage: applied,
                    hp: foe.hp,
                    overkillAfterHit: remaining,
                    source: sourceId
                });

                if (foe.hp === 0) {
                    kills.push({
                        id: foe.id,
                        level: foe.level,
                        role: foe.role
                    });
                }

                return remaining;
            }

            // Resolve each opponent's own strike before transferring excess.
            for (const strike of strikes) {
                const remaining = applyOverrunHit(
                    strike.foe,
                    strike.attempted,
                    strike.foe.id
                );

                if (remaining > 0) {
                    excess.push({
                        sourceId: strike.foe.id,
                        amount: remaining
                    });
                }
            }

            // Match ordinary spillover priority: lowest surviving HP.
            // No additional combat RNG is consumed.
            for (const spill of excess) {
                let remaining = spill.amount;

                while (remaining > 0) {
                    const survivor = lowestHpFoe();
                    if (!survivor) break;

                    remaining = applyOverrunHit(
                        survivor,
                        remaining,
                        spill.sourceId
                    );
                }
            }

            if (bruteCoverApplied) {
                recordTactic(ex + 1, 'cover', {
                    source: brute?.id || null,
                    count: stompTargets.filter(foe => foe.role !== 'brute').length
                });
                effects.push('Brute Guard halved AoE damage to backline foes');
            }


            damage = totalAttempted;

            assert(
                Number.isFinite(totalApplied) &&
                totalApplied <= totalAttempted,
                'Overrun applied damage exceeds its locked attack budget'
            );

        } else if (!fleeing && !(bodyguardActive && tansyDownAtStart)) {
            const baseHit = Math.max(1, effectiveAttack - targetDefense + p + vitalsBonus);
            const physicalDamage = p === 1 ? 1 : baseHit;
            damage = physicalDamage + fireDamage;
            assert(Number.isFinite(damage), 'Player damage is not finite');
            hits = dealDamage(s, target, damage, kills);
        } else if (!fleeing && bodyguardActive && tansyDownAtStart) {
            // No attacker remains. Neither the die nor minimum damage
            // may create a strike. Reactive Keystones remain available.
            effects.push('Bodyguard held position without attacking');
        }

        if (!fleeing && hits.length > 0) {
            if (fireDamage > 0) {
                const covered = isAoE && !patchActive &&
                    Boolean(brute) && target.role !== 'brute';

                const primaryHit = hits.find(hit =>
                    hit.id === target.id &&
                    (!isAoE || hit.source === target.id)
                );

                recordTactic(ex + 1, 'ice_melee', {
                    target: target.id,
                    frost: fireDamage,
                    shred: Math.max(2, 2 * enemyTier(target.level)),
                    covered,
                    primaryDamage: primaryHit?.damage || 0
                });
            }

            if (actions.tansy === 'vitals') {
                recordTactic(ex + 1, 'vitals', {
                    target: target.id,
                    bonusAttack: 2 * c.weasels.active + raised.archerAttack,
                    pierce: vitalsBonus,
                    glancing: p === 1
                });
            }
        }

        for (const hit of hits) {
            hit.damageSource = isAoE ? 'overrun' : 'attack';
            hit.spillover = isAoE
                ? hit.source !== hit.id
                : hit.id !== target.id;
        }

        if (
            visorBypassedGuard &&
            live(s).some(foe => foe.role === 'brute' && foe.id !== stunTargetId) &&
            hits.some(hit =>
                hit.id === target.id &&
                hit.hp === 0 &&
                hit.spillover !== true
            )
        ) {
            encounter.combatFeats.deadToRights = true;
        }

        /*
         * Q'tik participates in the direct strike against its resolved
         * primary target. Independent Keystone hits and transferred
         * overkill are not additional physical contacts by Q'tik.
         * Loose melee summons can separately touch Carapace through AoE.
         */
        const carapaceContacts = activeTelegraphs.filter(entry =>
            entry.effect?.reflectsQtikDamage === true &&
            hits.some(hit =>
                hit.id === entry.foe.id &&
                hit.damage > 0 &&
                !hit.spillover &&
                ['attack', 'overrun'].includes(hit.damageSource)
            )
        );

        if (carapaceContacts.length > 0) {
            const qtikContact = carapaceContacts.some(
                entry => entry.foe.id === target.id
            );

            const reflected = qtikContact
                ? Math.min(c.qtik.hp, qtikPersonalDamage)
                : 0;

            if (reflected > 0) {
                const beforeReflection = c.qtik.hp;
                c.qtik.hp -= reflected;
                recordVitality(ex + 1, 'qtik', 'spiked_carapace', beforeReflection, c.qtik.hp);
                encounter.crewTookDamage = true;
                effects.push(`Spiked Carapace reflected ${reflected} pure damage to Q'tik`);
            }
            if (
                !tansyDownAtStart &&
                c.weasels.active > 0 &&
                actions.tansy !== 'recall'
            ) {
                destroyWeasel(effects, 'Spiked Carapace');
            }
        }

        countCleanSweepDefeats();

        const foesAfterStrike = live(s);
        const reflectionDownedQtik =
            !qtikDownAtStart && c.qtik.hp === 0;

        // A lethal reflection ends this exchange. Never convert the
        // pending enemy response into an unexpected unshielded strike
        // against Tansy before the player can choose a Last Stand.
        // Simultaneous victory still follows ordinary reward handling.
        if (foesAfterStrike.length === 0 || reflectionDownedQtik) {
            logs.push({
                exchange: ex + 1,
                playerRoll: p,
                enemyRoll: null,
                target: target.id,
                crit: false,
                damage,
                hits,
                enemyMiss: null,
                enemyAttackAbsorbed: false,
                frontlineDamage: 0,
                backlineDamage: 0,
                effects: [
                    ...effects,
                    foesAfterStrike.length === 0
                        ? 'Last foe slain before enemy response'
                        : 'Spiked Carapace downed Q’tik before enemy response'
                ],
                qtikHp: c.qtik.hp,
                tansyHp: c.tansy.hp,
                livingFoes: foesAfterStrike.map(foe => ({
                    id: foe.id,
                    hp: foe.hp
                }))
            });
            break;
        }

        const responseTelegraphs = activeTelegraphs.filter(
            entry => entry.foe.hp > 0 && entry.effect && entry.effect.name !== 'call_reinforcements'
        );
        const responseEffects = responseTelegraphs.map(entry => entry.effect);
        const telegraphBleedMultiplier = responseEffects.reduce((t, ef) => t * Number(ef.bleedMultiplier || 1), 1);
        const telegraphExtraDebuffStacks = responseEffects.reduce((t, ef) => t + Number(ef.extraDebuffStacks || 0), 0);
        const telegraphDestroysMeleeWeasel = responseEffects.some(ef => ef.destroysMeleeWeasel);
        const telegraphTansySplashPercent = responseEffects.reduce((t, ef) => t + Number(ef.tansySplashPercent || 0), 0);

        const frontliners = live(s).filter(
            foe => foe.id !== stunnedFoeId && ['brute', 'elite', 'boss'].includes(foe.role)
        );

        // A living frontline gives Menders the confidence to heal.
        // A temporary Stun interrupts attacks, not physical protection.
        const protectedMender = live(s).some(
            foe => ['brute', 'elite', 'boss'].includes(foe.role)
        );

        let frontlineDamage = 0;
        let backlineDamage = 0;
        let enemyHitCount = 0;
        let shadowWarderSavedTansy = false;
        let bodyguardFullInterceptUsed = false;

        if (!enemyMiss) {
            if (permafrostSuppressesSix) {
                effects.push('Permafrost Seal suppressed enemy roll-6 spike');
            }

            const castingBuffer = live(s).find(
                foe => foe.role === 'buffer' && foe.id !== stunnedFoeId && !visorDisrupts(foe, effE, ex)
            );
            if (castingBuffer) {
                encounter.bufferId = castingBuffer.id;
                encounter.cleanSweepBroken = true;
                effects.push(`${castingBuffer.id} activated +${3 * enemyTier(castingBuffer.level)} Pack DEF`);
            }

            if (frontliners.length > 0) {
                const lead = frontliners[0];
                // Without Q'tik on the frontline, her DEF and 90% (/10) mitigation are offline.
                const unshielded = c.qtik.hp === 0;
                let baseBleed = unshielded
                    ? lead.atk
                    : Math.max(1, Math.round((lead.atk - effectiveDefense) / 10));
                if (!unshielded && bodyguardActive) baseBleed = Math.max(1, baseBleed - 1);
                if (!tansyDownAtStart) baseBleed = Math.max(1, baseBleed - raised.bruteReduction);
                baseBleed += enemyTier(lead.level) * Math.max(0, frontliners.length - 1);

                const buffer = currentBuffer();
                if (buffer) baseBleed += enemyTier(buffer.level);
                if (telegraphBleedMultiplier > 1) {
                    baseBleed *= telegraphBleedMultiplier;
                    effects.push('Telegraphs multiplied Base Bleed');
                }

                const rollDamage = effE === 6 ? 4 : effE === 5 ? 2 : effE >= 3 ? 1 : 0;
                frontlineDamage = baseBleed + rollDamage + passiveBleedBonus(encounter);
                recordTactic(ex + 1, 'incoming', {
                    source: lead.id,
                    owner: unshielded ? 'tansy' : 'qtik',
                    method: 'frontline',
                    amount: frontlineDamage,
                    contributors: frontliners.length
                });
                enemyHitCount++;
                if (unshielded) {
                    effects.push(`${lead.id} struck unshielded Tansy for ${frontlineDamage} damage`);
                }

                if (telegraphDestroysMeleeWeasel) {
                    if (actions.tansy !== 'recall') {
                        destroyWeasel(effects, 'Sweeping Cleave');
                    }
                    const splash = Math.ceil(crewStats.tansyMaxHp * telegraphTansySplashPercent / 100);
                    if (bodyguardActive) {
                        recordPrevention(ex + 1, 'tansy', 'bodyguard_cleave', splash);
                        effects.push('Bodyguard blocked Sweeping Cleave splash to Tansy');
                    } else {
                        backlineDamage += splash;
                        recordTactic(ex + 1, 'incoming', {
                            source: responseTelegraphs.find(
                                entry => entry.effect.tansySplashPercent
                            )?.foe.id || null,
                            owner: c.tansy.hp > 0 ? 'tansy' : 'qtik',
                            method: 'cleave',
                            amount: splash
                        });
                        effects.push(`Sweeping Cleave dealt ${splash} splash to Tansy`);
                    }
                }
            }

            for (const foe of live(s)) {
                const tier = enemyTier(foe.level);
                const isSpecialist = ['archer', 'mender', 'hexer', 'buffer'].includes(foe.role);

                if (foe.id === stunnedFoeId) {
                    effects.push(`${foe.id} lost its Ex1 response to Stun`);
                    continue;
                }
                if (isSpecialist && visorDisrupts(foe, effE, ex)) {
                    recordTactic(ex + 1, 'visor', {
                        target: foe.id,
                        role: foe.role,
                        guaranteed: visorGuaranteedExchange === ex,
                        shotPower: foe.role === 'archer'
                            ? (3 * tier + foe.level) * (effE === 6 ? 2 : 1)
                            : 0
                    });
                    effects.push(`Visor disrupted ${foe.id}'s ${foe.role} action`);
                    continue;
                }

                if (foe.role === 'archer') {
                    encounter.cleanSweepBroken = true;
                    const amount = (3 * tier + foe.level) * (effE === 6 ? 2 : 1);
                    if (bodyguardActive) {
                        if (c.level >= QTIK_AWAKENING_LEVEL && !bodyguardFullInterceptUsed) {
                            bodyguardFullInterceptUsed = true;
                            defenseEvents.push({ exchange: ex + 1, source: 'bodyguard', attacker: foe.id, redirected: amount, remaining: 0 });
                            frontlineDamage += amount;
                            enemyHitCount++;
                            effects.push(`Bodyguard intercepted ${foe.id}'s shot (${amount} to Q'tik)`);
                        } else {
                            const redirected = Math.ceil(amount / 2);
                            const toTansy = amount - redirected;
                            defenseEvents.push({ exchange: ex + 1, source: 'bodyguard', attacker: foe.id, redirected, remaining: toTansy });
                            frontlineDamage += redirected;
                            backlineDamage += toTansy;
                            enemyHitCount++;
                            effects.push(`Bodyguard split ${foe.id}'s shot (${redirected} to Q'tik, ${toTansy} to Tansy)`);
                        }
                    } else {
                        backlineDamage += amount;
                        recordTactic(ex + 1, 'incoming', {
                            source: foe.id,
                            owner: c.tansy.hp > 0 ? 'tansy' : 'qtik',
                            method: 'skirmisher',
                            amount
                        });
                        enemyHitCount++;
                        effects.push(`${foe.id} dealt ${amount} damage to Tansy`);
                    }
                } else if (foe.role === 'mender') {
                    if (!protectedMender) {
                        encounter.cleanSweepBroken = true;
                        frontlineDamage++;
                        recordTactic(ex + 1, 'incoming', {
                            source: foe.id,
                            owner: c.qtik.hp > 0 ? 'qtik' : 'tansy',
                            method: 'panic',
                            amount: 1
                        });
                        enemyHitCount++;
                        effects.push(`${foe.id} dealt 1 panicked melee bleed`);

                    } else {
                        const wounded = [...live(s)]
                            .filter(ally => ally.hp < mobStats(ally.level, ally.role).maxHp)
                            .sort((a, b) =>
                                a.hp / mobStats(a.level, a.role).maxHp - b.hp / mobStats(b.level, b.role).maxHp
                            )[0];
                        if (wounded) {
                            encounter.cleanSweepBroken = true;
                            const amount = Math.min(10 * tier, mobStats(wounded.level, wounded.role).maxHp - wounded.hp);
                            wounded.hp += amount;
                            recordTactic(ex + 1, 'enemy_heal', {
                                source: foe.id,
                                target: wounded.id,
                                amount,
                                hpAfter: wounded.hp,
                                method: 'mender'
                            });
                            effects.push(`${foe.id} healed ${wounded.id} for ${amount}`);
                        }
                    }
                } else if (foe.role === 'hexer') {
                    if (encounter.debuffImmunityTurn === encounter.turn) {
                        recordAffliction(ex + 1, foe, 'hex', 'blocked', 0, 0);
                        effects.push(`Cleansing immunity blocked ${foe.id}'s Hex`);
                        continue;
                    }
                    encounter.cleanSweepBroken = true;
                    const stacks = (effE === 6 ? 2 : 1) + telegraphExtraDebuffStacks;
                    const before = Number(encounter.hexStacks[foe.id] || 0);
                    encounter.hexStacks[foe.id] = before + stacks;
                    recordAffliction(ex + 1, foe, 'hex', 'applied', before, before + stacks);
                    effects.push(`${foe.id} added ${stacks} hex stack(s)`);
                }
            }

            if (frontliners.length > 0) {
                const stacks = (effE === 6 ? 2 : 1) + telegraphExtraDebuffStacks;
                for (const foe of eliteBossFoes) {
                    if (foe.hp <= 0 || foe.id === stunnedFoeId || !foe.passive) continue;
                    if (encounter.debuffImmunityTurn === encounter.turn) {
                        recordAffliction(ex + 1, foe, foe.passive, 'blocked', 0, 0);
                        effects.push(`Cleansing immunity blocked ${foe.id}'s passive stacks`);
                        continue;
                    }
                    if (visorDisrupts(foe, effE, ex)) {
                        recordTactic(ex + 1, 'visor_passive', {
                            target: foe.id,
                            passive: foe.passive,
                            stacks,
                            guaranteed: visorGuaranteedExchange === ex
                        });
                        effects.push(`Visor disrupted ${foe.id}'s passive`);
                        continue;
                    }

                    const before = Number(foe.passiveStacks || 0);
                    foe.passiveStacks = before + stacks;
                    recordAffliction(
                        ex + 1, foe, foe.passive, 'applied', before, foe.passiveStacks
                    );
                    effects.push(`${foe.id} ${foe.passive} stack ${foe.passiveStacks}`);
                }
            }

            if (enemyHitCount > 0) {
                for (const { foe, effect } of responseTelegraphs) {
                    if (!effect.healPerHit || foe.hp <= 0) continue;
                    const healed = Math.min(effect.healPerHit * enemyHitCount, foe.maxHp - foe.hp);
                    foe.hp += healed;
                    if (healed > 0) {
                        recordTactic(ex + 1, 'enemy_heal', {
                            source: foe.id,
                            target: foe.id,
                            amount: healed,
                            hpAfter: foe.hp,
                            method: 'aether_drain'
                        });
                    }
                    effects.push(`${foe.id} Aether-Drain restored ${healed} HP`);
                }
            }
        }

        // Whenever one protagonist is down, all incoming damage lands on the survivor.
        if (c.qtik.hp === 0) {
            backlineDamage += frontlineDamage;
            frontlineDamage = 0;
        } else if (c.tansy.hp === 0) {
            frontlineDamage += backlineDamage;
            backlineDamage = 0;
        }

        // Tansy's Umbral Ward (1/turn): sacrifices 1 loose weasel to absorb damage aimed at Tansy.
        if (
            tansyTrinketId === 'umbral_ward' &&
            !tansyTrinketTriggered &&
            backlineDamage > 0 &&
            c.tansy.hp > 0 &&
            c.weasels.active > 0
        ) {
            const absorb = Math.min(backlineDamage, tansyTrinketPower);
            backlineDamage -= absorb;
            recordPrevention(ex + 1, 'tansy', 'umbral_ward', absorb);
            c.weasels.active -= 1;
            weaselsDestroyed += 1;
            tansyTrinketTriggered = true;
            if (backlineDamage === 0) encounter.trinketFeats.noDent = true;
            effects.push(
                `Umbral Ward sacrificed 1 loose weasel to absorb ${absorb} damage aimed at Tansy`
            );
        }

        if (frontlineDamage > 0 || backlineDamage > 0) encounter.crewTookDamage = true;
        const qtikBeforeResponse = c.qtik.hp;
        const tansyBeforeResponse = c.tansy.hp;
        c.qtik.hp = Math.max(0, c.qtik.hp - frontlineDamage);
        recordVitality(ex + 1, 'qtik', 'enemy_response', qtikBeforeResponse, c.qtik.hp);

        if (qtikTrinketId === 'thorns_ward' && !qtikTrinketTriggered && frontlineDamage > 0 && live(s).length > 0) {
            const thornsDmg = Math.max(2, Math.round(qtikTrinketStat * 1.5 + effectiveDefense * 0.5));
            const thornsTarget = frontliners.find(foe => foe.hp > 0) || lowestHpFoe();
            if (thornsTarget) {
                const thornsHits = dealDamage(s, thornsTarget, thornsDmg, kills);
                thornsHits.forEach((hit, index) => {
                    hit.damageSource = 'thorns_ward';
                    hit.spillover = index > 0;
                });
                hits.push(...thornsHits);
                damage += thornsDmg;
                if (thornsHits.some(hit => hit.hp === 0)) {
                    encounter.trinketFeats.reactiveKill = true;

                    if (
                        thornsHits.some(hit =>
                            hit.hp === 0 &&
                            ['elite', 'boss'].includes(
                                s.encounter.foes.find(foe => foe.id === hit.id)?.role
                            )
                        )
                    ) {
                        encounter.trinketFeats.reactiveEliteKill = true;
                    }
                }
                qtikTrinketTriggered = true;
                effects.push(`Thorns Ward reflected ${thornsDmg} damage to ${thornsTarget.id}`);
            }
        }

        countCleanSweepDefeats();

        // Once per fight, an active Shadow-Warder sacrifices itself to prevent a lethal hit on Tansy.
        if (backlineDamage > 0 && c.tansy.hp > 0 && c.tansy.hp - backlineDamage <= 0) {
            const warderIndex = (c.shadows?.active || []).findIndex(
                entry => entry.type === 'warder' && !encounter.shadowWarderSacrificeUsed.includes(entry.id)
            );
            if (warderIndex >= 0) {
                const [sacrificed] = c.shadows.active.splice(warderIndex, 1);
                encounter.shadowWarderSacrificeUsed.push(sacrificed.id);
                c.tansy.hp = 1;
                shadowWarderSavedTansy = true;
                const saveMessage =
                    'Shadow-Warder sacrificed itself to intercept a lethal blow on Tansy (1 HP remaining)';
                effects.push(saveMessage);
            }
        }
        if (!shadowWarderSavedTansy) c.tansy.hp = Math.max(0, c.tansy.hp - backlineDamage);

        recordVitality(ex + 1, 'tansy', 'enemy_response', tansyBeforeResponse, c.tansy.hp);

        if (shadowWarderSavedTansy) {
            recordPrevention(
                ex + 1, 'tansy', 'shadow_warder',
                backlineDamage - (tansyBeforeResponse - c.tansy.hp)
            );
        }

        // Regeneration includes Grave Rot stacks inflicted this exchange.

        const effectiveRegen = crewStats.regen - passiveRegenPenalty(encounter);

        if (c.qtik.hp > 0) {
            const beforeRegen = c.qtik.hp;
            c.qtik.hp = Math.max(0, Math.min(crewStats.qtikMaxHp, c.qtik.hp + effectiveRegen));

            recordVitality(
                ex + 1, 'qtik',
                effectiveRegen < 0 ? 'grave_chill' : 'regeneration',
                beforeRegen, c.qtik.hp
            );

            if (effectiveRegen < 0) {
                effects.push(`Negative regeneration dealt ${beforeRegen - c.qtik.hp} internal damage`);
            }
        }

        // Shadow-Mender life-leech: drains a living foe and feeds the lowest-HP% living ally.
        const menderDrain = shadowMechanics(c).menderDrain;
        if (!fleeing && !tansyDownAtStart && c.tansy.hp > 0 && menderDrain > 0 && live(s).length > 0) {
            const drainTarget = target.hp > 0 ? target : lowestHpFoe();
            if (drainTarget) {
                const drainHits = dealDamage(s, drainTarget, menderDrain, kills);
                const drained = drainHits.reduce((sum, hit) => sum + hit.damage, 0);
                drainHits.forEach((hit, index) => {
                    hit.damageSource = 'shadow_mender';
                    hit.spillover = index > 0;
                });
                hits.push(...drainHits);
                damage += drained;

                let healedOwner = null;
                let healedAmount = 0;
                if (drained > 0) {
                    const qtikAlive = c.qtik.hp > 0;
                    const tansyAlive = c.tansy.hp > 0;
                    const qtikPct = qtikAlive ? c.qtik.hp / crewStats.qtikMaxHp : Infinity;
                    const tansyPct = tansyAlive ? c.tansy.hp / crewStats.tansyMaxHp : Infinity;
                    const recipient = qtikPct <= tansyPct
                        ? (qtikAlive ? 'qtik' : null)
                        : (tansyAlive ? 'tansy' : null);

                    if (recipient) {
                        const maxHp = recipient === 'qtik' ? crewStats.qtikMaxHp : crewStats.tansyMaxHp;
                        const beforeHp = c[recipient].hp;
                        c[recipient].hp = Math.min(maxHp, beforeHp + drained);
                        healedAmount = c[recipient].hp - beforeHp;
                        healedOwner = recipient;
                        recordVitality(
                            ex + 1, recipient, 'shadow_mender',
                            beforeHp, c[recipient].hp
                        );
                    }

                    const recipientName = healedOwner === 'qtik' ? "Q'tik" : 'Tansy';
                    effects.push(
                        healedAmount > 0
                            ? `Shadow-Mender drained ${drained} HP from ${drainTarget.id} and healed ${recipientName} for ${healedAmount} HP`
                            : `Shadow-Mender drained ${drained} HP from ${drainTarget.id}`
                    );
                }
            }
        }

        countCleanSweepDefeats();

        logs.push({
            exchange: ex + 1, playerRoll: p, enemyRoll: e, target: target.id, crit: false,
            damage, hits, enemyMiss, enemyAttackAbsorbed: shadowWarderSavedTansy,
            frontlineDamage, backlineDamage, effectiveRegen, effects,
            qtikHp: c.qtik.hp, tansyHp: c.tansy.hp,
            livingFoes: live(s).map(foe => ({ id: foe.id, hp: foe.hp }))
        });
    }

    // Swarm Momentum replenishes missing loose weasels after a full 3-exchange turn.
    let momentum = null;
    if (logs.length === 3 && live(s).length > 0 && c.qtik.hp > 0 && c.tansy.hp > 0) {
        const activeBefore = c.weasels.active;
        const looseCapacity = maxWeasels - shadowMechanics(c).slots;
        const quota = 1 + Math.floor(looseCapacity / 4);
        const restored = Math.min(Math.max(0, looseCapacity - activeBefore), quota);
        c.weasels.active += restored;
        momentum = {
            activeBefore, destroyedThisTurn: weaselsDestroyed, quota, restored,
            activeAfter: c.weasels.active, maximum: maxWeasels
        };
        if (restored > 0) turnEffects.push(`Swarm Momentum reformed ${restored} weasel(s)`);
    }

    if (!fleeing && !tansyDownAtStart && c.tansy.hp > 0 && shadowMechanics(c).menderDrain > 0) {
        const livingIds = new Set(live(s).map(foe => foe.id));
        const hex = Object.keys(encounter.hexStacks || {}).find(
            id => livingIds.has(id) && encounter.hexStacks[id] > 0
        );
        if (hex) {
            const foe = encounter.foes.find(entry => entry.id === hex);
            const before = encounter.hexStacks[hex];
            encounter.hexStacks[hex] -= 1;
            if (foe) {
                recordAffliction('end', foe, 'hex', 'mender', before, before - 1);
            }
            if (encounter.hexStacks[hex] === 0) delete encounter.hexStacks[hex];
            turnEffects.push('Shadow-Mender cleansed one Hexer stack');
        } else {
            const passiveFoe = eliteBossFoes.find(
                foe => foe.hp > 0 && Number(foe.passiveStacks || 0) > 0
            );
            if (passiveFoe) {
                const before = passiveFoe.passiveStacks;
                passiveFoe.passiveStacks -= 1;
                recordAffliction(
                    'end', passiveFoe, passiveFoe.passive,
                    'mender', before, passiveFoe.passiveStacks
                );

                turnEffects.push(`Shadow-Mender cleansed one ${passiveFoe.id} passive stack`);
            }
        }
    }

    encounter.narrativeTurns ||= [];
    const narrativeTurn = combatNarrativeTurn(
        encounter, actions, logs, kills, itemUse, turnEffects
    );
    narrativeTurn.vitalityEvents = vitalityEvents;
    narrativeTurn.defenseEvents = defenseEvents;
    narrativeTurn.afflictionEvents = afflictionEvents;
    narrativeTurn.tacticalEvents = tacticalEvents;
    narrativeTurn.startingHealth = startingHealth;
    narrativeTurn.foeCondition = encounter.foes.map(foe => ({
        id: foe.id,
        hp: foe.hp,
        maxHp: foe.maxHp,
        level: foe.level
    }));

    narrativeTurn.crewCondition = {
        qtikHp: c.qtik.hp,
        qtikMaxHp: crewStats.qtikMaxHp,
        tansyHp: c.tansy.hp,
        tansyMaxHp: crewStats.tansyMaxHp,
        weasels: c.weasels.active,
        weaselsDestroyed,
        weaselsRestored: momentum?.restored || 0
    };

    narrativeTurn.afflictionTotals = {
        attackLoss: currentHexPenalty() + passiveAttackPenalty(encounter),
        defenseLoss: currentHexPenalty() + passiveDefensePenalty(encounter),
        regenLoss: passiveRegenPenalty(encounter),
        bleedBonus: passiveBleedBonus(encounter),
        effectiveRegen: crewStats.regen - passiveRegenPenalty(encounter)
    };

    narrativeTurn.exchangesResolved = logs.length;

    const combatNames = new Map(encounter.foes.map((foe, index) => [
        foe.id, foe.identity || combatFoeLabel(foe, index)
    ]));
    const readableEffect = text => {
        let line = String(text);
        for (const [id, label] of [...combatNames.entries()].sort(
            (a, b) => b[0].length - a[0].length
        )) {
            line = line.replaceAll(id, label);
        }
        return line.replaceAll('grave_chill', 'Grave Rot');
    };

    narrativeTurn.controlNotes = turnEffects
        .filter(text => !text.startsWith('Shadow-Mender cleansed'))
        .map(readableEffect);

    narrativeTurn.exchangeDetails = logs.map(log => ({
        exchange: log.exchange,
        playerRoll: fleeing ? null : log.playerRoll,
        enemyRoll: log.enemyRoll,
        notes: [
            ...(log.enemyMiss && !log.effects.some(text => text.startsWith('Ice Patch knocked down'))
                ? ['Enemy response missed'] : []),
            ...log.effects.filter(text =>
                /knocked down|suppressed|lost its Ex1 response|intercepted with Guard|halved AoE|Visor disrupted|Target exposed|destroyed 1 melee weasel|Aether-Drain restored| healed |activated \+|Retargeted|Last foe slain|multiplied Base Bleed/.test(text)
            ).map(readableEffect)
        ]
    }));

    narrativeTurn.damageEvents = logs.flatMap(log =>
        (log.hits || [])
            .filter(hit => hit.damage > 0)
            .map(hit => ({
                exchange: log.exchange,
                source: hit.damageSource || 'attack',
                target: hit.id,
                amount: hit.damage,
                hpBefore: hit.hp + hit.damage,
                hpAfter: hit.hp,
                defeated: hit.hp === 0,
                spillover: hit.spillover === true
            }))
    );

    narrativeTurn.recipients = {
        intended: actions.target || null,

        stun: stunTargetId,
        interceptedStun: Boolean(
            stunTargetId && stunTargetId !== actions.target
        ),
        attacks: logs.map(log => ({
            exchange: log.exchange,
            target: fleeing || (actions.qtik === 'bodyguard' && tansyDownAtStart)
                ? null
                : log.target,
            area: actions.tansy === 'overrun'

        }))
    };

    encounter.narrativeTurns.push(narrativeTurn);

    const fallenThisTurn = ['qtik', 'tansy'].filter(
        owner => (owner === 'qtik' ? !qtikDownAtStart : !tansyDownAtStart) && c[owner].hp === 0
    );
    const casualties = recordEncounterCasualties(s);
    if (casualties && live(s).length > 0) {
        const totalDefeat = c.qtik.hp === 0 && c.tansy.hp === 0;
        const death = totalDefeat
            ? { ...finishEncounterRespawns(s, true), newlyFallen: fallenThisTurn }
            : fallenThisTurn.length > 0
                ? {
                    fallen: [...casualties.fallen],
                    newlyFallen: fallenThisTurn,
                    xpLost: casualties.xpLost,
                    respawned: false,
                    totalDefeat: false
                }
                : null;

        encounter.hexStacks = Object.fromEntries(
            Object.entries(encounter.hexStacks).filter(([id]) => live(s).some(foe => foe.id === id))
        );
        if (!currentBuffer()) delete encounter.bufferId;
        for (const foe of eliteBossFoes) {
            if (foe.hp === 0) foe.nextTelegraph = null;
        }
        if (!totalDefeat) {
            for (const foe of eliteBossFoes.filter(foe => foe.hp > 0)) {
                const sides = foe.role === 'boss' && foe.reinforcementsCalled !== true
                    ? BOSS_TELEGRAPHS.length
                    : ELITE_TELEGRAPHS.length;
                foe.nextTelegraph = chooseNextTelegraph(foe, roll(s, sides));
                delete foe.lastCancelledTelegraph;
            }
        }

        return {
            ok: true, turn: encounter.turn, rolls: tape, flee: fleeing ? tape.flee : null,
            itemUse, exchanges: logs,
            turnEffects: [
                ...turnEffects,
                ...(totalDefeat
                    ? ['Both protagonists fell; the encounter ended']
                    : fallenThisTurn.length > 0
                        ? ['One protagonist fell; the survivor can push on or flee']
                        : [])
            ],
            weaselsDestroyed, momentum, kills,
            rewards: { xp: 0, silver: 0, applied: false, resolved: false, loot: [], treasure: null, packDrop: null, trophies: [] },
            levelUps: [], questGate: null, packCleared: false, death,
            state: s, derived: derived(s.crew)
        };
    }

    const encounterRewards = finalizeEncounterRewards(s, kills.map(kill => kill.id));
    let levelUps = [];
    let questGate = null;

    if (encounterRewards.resolved) {
        // Capture victory conditions before XP, quest rewards or respawns.
        const victoryStats = derived(c);
        const activeShadowCount = (c.shadows?.active || [])
            .reduce((sum, entry) => sum + Number(entry.count || 0), 0);

        encounter.combatFeats.pureShadow =
            activeShadowCount >= 2 && c.weasels.active === 0;

        encounter.combatFeats.byAHair =
            (c.qtik.hp > 0 && c.qtik.hp * 100 <= victoryStats.qtikMaxHp * 15) ||
            (c.tansy.hp > 0 && c.tansy.hp * 100 <= victoryStats.tansyMaxHp * 15);

        levelUps = applyXp(c, encounterRewards.xp);
        c.purse += encounterRewards.silver;
        questGate = completeLinkedCombatQuestGate(s);
        if (questGate?.questCompletion?.levelUps?.length) {
            levelUps.push(...questGate.questCompletion.levelUps);
        }
    }

    encounter.hexStacks = Object.fromEntries(
        Object.entries(encounter.hexStacks).filter(([id]) => live(s).some(foe => foe.id === id))
    );
    if (!currentBuffer()) delete encounter.bufferId;
    for (const foe of eliteBossFoes) {
        if (foe.hp === 0) foe.nextTelegraph = null;
    }

    if (live(s).length === 0) {
        encounter.status = 'cleared';

        markInstanceRoomThreatCleared(s);
        markOutdoorEliteCleared(s);

    } else if (eliteBossFoes.some(foe => foe.hp > 0) && c.qtik.hp > 0 && c.tansy.hp > 0) {
        for (const foe of eliteBossFoes.filter(foe => foe.hp > 0)) {
            const sides = foe.role === 'boss' && foe.reinforcementsCalled !== true
                ? BOSS_TELEGRAPHS.length
                : ELITE_TELEGRAPHS.length;
            foe.nextTelegraph = chooseNextTelegraph(foe, roll(s, sides));
            delete foe.lastCancelledTelegraph;
        }
    }

    c.weasels.max = 3 + Math.floor(c.level / 2);
    // If the final foe fell in the same exchange as a protagonist, keep victory and respawn the fallen member.
    const rawVictoryDeath = encounterRewards.resolved ? finishEncounterRespawns(s) : null;
    const victoryDeath = rawVictoryDeath ? { ...rawVictoryDeath, newlyFallen: fallenThisTurn } : null;
    const finalStats = derived(c);
    c.qtik.maxHp = finalStats.qtikMaxHp;
    c.qtik.def = finalStats.def;
    c.qtik.regen = finalStats.regen;
    c.tansy.maxHp = finalStats.tansyMaxHp;

    const result = {
        ok: true, turn: encounter.turn, rolls: tape, flee: fleeing ? tape.flee : null,
        itemUse, exchanges: logs, turnEffects, weaselsDestroyed, momentum, kills,
        rewards: {
            xp: encounterRewards.xp,
            xpBonus: clone(encounterRewards.xpBonus || null),
            silver: encounterRewards.silver,
            keystoneSalvage: clone(encounterRewards.keystoneSalvage || []),
            applied: encounterRewards.resolved,
            resolved: encounterRewards.resolved,
            loot: encounterRewards.loot,
            treasure: encounterRewards.treasure || null,
            packDrop: encounterRewards.packDrop || null,
            trophies: encounterRewards.trophies
        },

        levelUps, questGate, death: victoryDeath,
        packCleared: startingCount > 0 && live(s).length === 0,
        state: s, derived: finalStats
    };

    if (encounterRewards.resolved) {
        const shadowImprints = detectPostCombatShadowImprints(s);
        const previousOffer = s.pendingShadowImprints || null;
        const freshImprints = [];

        /*
         * Later means later, not until the next victory.
         * Preserve the strongest outstanding imprint of each role.
         * The victory receipt describes only genuinely new findings;
         * the binding window retains the accumulated outstanding offer.
         */
        if (shadowImprints?.imprints?.length) {
            const pendingByType = new Map(
                (previousOffer?.imprints || []).map(entry => [
                    entry.type,
                    clone(entry)
                ])
            );

            for (const imprint of shadowImprints.imprints) {
                const existing = pendingByType.get(imprint.type);
                const newTier = Number(imprint.shadowTier || 0);
                const oldTier = Number(existing?.shadowTier || 0);
                const newLevel = Number(imprint.sourceMobLevel || 0);
                const oldLevel = Number(existing?.sourceMobLevel || 0);

                const stronger = !existing ||
                    newTier > oldTier ||
                    (newTier === oldTier && newLevel > oldLevel);

                if (!stronger) continue;

                pendingByType.set(imprint.type, clone(imprint));
                freshImprints.push(clone(imprint));
            }

            if (freshImprints.length > 0) {
                s.pendingShadowImprints = {
                    ...clone(shadowImprints),
                    imprints: [...pendingByType.values()]
                };
            }
        }

        result.shadowImprints = freshImprints.length > 0
            ? {
                ...clone(shadowImprints),
                imprints: freshImprints
            }
            : null;

        encounter.victoryReceipt = {
            encounterId: encounter.id,
            foeRoster: encounter.foes.map(foe => ({
                id: foe.id,
                role: foe.role,
                identity: foe.identity || null,
                level: foe.level,
                maxHp: foe.maxHp
            })),

            xp: encounterRewards.xp,
            xpBonus: clone(encounterRewards.xpBonus || null),
            silver: encounterRewards.silver,
            keystoneSalvage: clone(encounterRewards.keystoneSalvage || []),
            loot: clone(encounterRewards.loot),
            treasure: clone(encounterRewards.treasure || null),
            packDrop: encounterRewards.packDrop ? clone(encounterRewards.packDrop) : null,
            questGate: questGate ? clone(questGate) : null,
            levelUps: clone(levelUps),
            xpProgress: { level: c.level, xp: c.xp },
            postFightHp: {
                qtik: c.qtik.hp, qtikMax: finalStats.qtikMaxHp,
                tansy: c.tansy.hp, tansyMax: finalStats.tansyMaxHp
            },
            death: victoryDeath ? clone(victoryDeath) : null,
            shadowImprints: result.shadowImprints
                ? clone(result.shadowImprints)
                : null,
            narrativeTurns: clone(encounter.narrativeTurns || [])
        };
    }

    function assertNoNonFinite(value, path = 'result') {
        if (typeof value === 'number') {
            assert(Number.isFinite(value), `${path} contains a non-finite number`);
        } else if (Array.isArray(value)) {
            value.forEach((child, index) => assertNoNonFinite(child, `${path}[${index}]`));
        } else if (value !== null && typeof value === 'object') {
            for (const [key, child] of Object.entries(value)) assertNoNonFinite(child, `${path}.${key}`);
        }
    }

    assertNoNonFinite(result);
    return result;
}

function createFoe({ id, level, role }) {
    const stats = mobStats(level, role);

    return {
        id,
        level,
        role,
        hp: stats.maxHp,
        maxHp: stats.maxHp,
        atk: stats.atk,
        def: stats.def
    };
}

/*
 * Pack tactics are encounter-level modifiers, separate from composition.
 *
 * The registry is intentionally declarative. A tactic may later define
 * player-visible instructions, eligibility, and turn hooks, but it must
 * never create an untracked foe, reward, or objective. The encounter saves
 * the selected tactic ID so revisits and narration use the same result.
 *
 * Elites and bosses can eventually use a parallel registry or explicitly
 * opt into compatible pack tactics. Do not make every combat role inspect
 * ad hoc tactic strings.
 */
const PACK_TACTICS = {
    none: {
        id: 'none',
        label: 'No special tactic',
        description: 'The group uses its ordinary role behavior.',
        minZone: 1,
        eligible: () => true
    },

    opening_pressure: {
        id: 'opening_pressure',
        label: 'Opening Pressure',
        description:
            'Reserved tactic. Ordinary role behavior applies.',
        minZone: 3,

        // Preserve compatibility with previously saved tactic IDs.
        // Do not assign new tactics until resolveTurn implements them.
        eligible: () => false
    }
};

function packTacticDefinition(id = 'none') {
    const tactic = PACK_TACTICS[id];

    assert(
        tactic,
        `Unknown pack tactic: ${id}`
    );

    return tactic;
}

function chooseInstancePackTactic(state, zone, composition, roomId) {
    const candidates = Object.values(PACK_TACTICS)
        .filter(tactic =>
            tactic.id !== 'none' &&
            zone >= tactic.minZone &&
            tactic.eligible(composition)
        );

    /*
     * Tactics are presentation/combat-plan selection, not combat events.
     * Use worldHash so creating an instance never advances the combat RNG.
     */
    if (candidates.length === 0) return 'none';

    const rollValue = worldHash(
        `${state.world.seed}:instance-tactic:${zone}:${roomId}`
    ) % 4;

    return rollValue === 0
        ? candidates[
            worldHash(
                `${state.world.seed}:instance-tactic-choice:` +
                `${zone}:${roomId}`
            ) % candidates.length
        ].id
        : 'none';
}

/*
 * Compositions 1–6 retain their saved three-foe identities, 7–12 have
 * four foes, and 13–18 have five foes. Zone selects the pack-size mix;
 * the crew's level never changes local pack size.
 */
const PACK_COMPOSITIONS = {
    1: ['brute', 'brute', 'brute'],
    2: ['brute', 'mender', 'archer'],
    3: ['brute', 'archer', 'archer'],
    4: ['brute', 'hexer', 'mender'],
    5: ['brute', 'buffer', 'archer'],
    6: ['brute', 'hexer', 'archer'],

    7: ['brute', 'mender', 'archer', 'buffer'],
    8: ['brute', 'archer', 'archer', 'mender'],
    9: ['brute', 'hexer', 'archer', 'buffer'],
    10: ['brute', 'mender', 'hexer', 'archer'],
    11: ['brute', 'buffer', 'archer', 'archer'],
    12: ['brute', 'hexer', 'mender', 'buffer'],

    13: ['brute', 'brute', 'archer', 'archer', 'mender'],
    14: ['brute', 'mender', 'mender', 'archer', 'hexer'],
    15: ['brute', 'hexer', 'hexer', 'archer', 'archer'],
    16: ['brute', 'buffer', 'archer', 'archer', 'archer'],
    17: ['brute', 'brute', 'mender', 'hexer', 'buffer'],
    18: ['brute', 'mender', 'mender', 'archer', 'archer']
};

function packSizeOffsetForRoll(zone, sizeRoll10) {
    int(zone, 'pack zone', 1);

    // Zone 1: 100% 3-foe packs while the crew is still gearing up
    if (zone === 1) return 1;
    // Zones 2–3: 20% 3-foe / 50% 4-foe / 30% 5-foe
    if (zone <= 3) return sizeRoll10 <= 2 ? 1 : sizeRoll10 <= 7 ? 7 : 13;
    // Zone 4+: 40% 4-foe / 60% 5-foe
    return sizeRoll10 <= 4 ? 7 : 13;
}

function instancePackComposition(state, zone, roomId) {
    const key =
        `${state.world.seed}:instance-composition:${zone}:${roomId}`;
    const sizeRoll10 = 1 + (worldHash(`${key}:size`) % 10);
    const variant = worldHash(`${key}:variant`) % 6;

    return packSizeOffsetForRoll(zone, sizeRoll10) + variant;
}

function spawnNormalPack({
    zone,
    bracket = 'mid',
    composition = 2,
    encounterId = `normal-pack-z${zone}`,
    baseLevel = null
}) {
    assert(Number.isInteger(zone) && ZONES[zone], `Unknown zone: ${zone}`);
    const bracketIndex = { low: 0, mid: 1, high: 2 }[bracket];
    assert(bracketIndex !== undefined, `Invalid bracket for zone ${zone}: ${bracket}`);
    assert(Number.isInteger(composition) && PACK_COMPOSITIONS[composition], 'Pack composition must identify a supported roster (1–18)');

    const resolvedBase = int(baseLevel, 'pack regional base level', 1);
    const mobLevel = zoneMobLevels(zone, resolvedBase)[bracketIndex];
    const roles = PACK_COMPOSITIONS[composition];
    const foes = roles.map((role, index) => createFoe({
        id: `${encounterId}-${role}-${index + 1}`,
        level: mobLevel,
        role
    }));

    const pureFodder = composition === 1;
    const lockedRewards = {
        kind: 'normal_pack',
        listedPackXp: pureFodder ? 12 * mobLevel : 8 * mobLevel,
        autoSalvage: foes.reduce((total, foe) => total + silverForKill(foe), 0),
        foeCount: foes.length,
        resolved: false
    };

    return {
        ok: true,
        encounter: {
            id: encounterId,
            status: 'active',
            turn: 0,
            zone,
            type: 'normal_pack',
            bracket,
            composition,
            compositionName: pureFodder
                ? 'Pure Fodder Swarm'
                : foes.length >= 5
                    ? 'Five-Foe Tactical Pack'
                    : foes.length === 4
                        ? 'Four-Foe Tactical Pack'
                        : 'Mixed Tactical Squad',

            enemyTier: zoneTierFromBaseLevel(resolvedBase),
            foes,
            packDropRoll: null,
            curiosityRoll: null,
            rumorRoll: null,
            lootSeed: null,
            questSeed: null,
            rewards: lockedRewards,
            used: { stun: false, stunCount: 0, icePatch: false, icePatchCount: 0, surge: false },
            hexStacks: {},
            exposed: 0
        },
        rewards: lockedRewards
    };
}

const PASSIVES = {
    1: 'armor_sunder',
    2: 'grave_chill',
    3: 'withering_lethargy',
    4: 'serrated_bleed'
};

function spawnEncounter(test) {
    assert(test.state && typeof test.state === 'object', 'spawn requires state');
    const state = clone(test.state);

    assert(state.crew, 'spawn requires state.crew');
    assert(state.crew.qtik, 'spawn requires state.crew.qtik');
    assert(state.crew.tansy, 'spawn requires state.crew.tansy');
    assert(state.crew.weasels, 'spawn requires state.crew.weasels');
    assert(state.crew.gear?.tansy, 'spawn requires state.crew.gear.tansy');
    assert(state.crew.gear?.qtik, 'spawn requires state.crew.gear.qtik');
    assert(
        state.inventory && typeof state.inventory === 'object' && !Array.isArray(state.inventory),
        'spawn requires top-level state.inventory; do not nest it inside state.crew'
    );

    state.inventory.bagReserves ??= [];
    state.inventory.activeTradeListings ??= [];
    assert(Array.isArray(state.inventory.bagReserves), 'spawn requires state.inventory.bagReserves to be an array');
    assert(Array.isArray(state.inventory.activeTradeListings), 'spawn requires state.inventory.activeTradeListings to be an array');

    // Spawn callers may provide the zone directly or rely on the saved state.
    const zone = test.zone ?? state.zone;
    assert(Number.isInteger(zone) && ZONES[zone], `Unknown zone: ${zone}`);
    test = { ...test, zone };

    assert(
        !state.encounter ||
        state.encounter.status === 'fled' ||
        (['cleared', 'dead'].includes(state.encounter.status) && state.encounter.rewards?.resolved === true),
        'Cannot spawn while an encounter is active or has unresolved rewards'
    );

    const requestedKind = test.encounterType || 'normal_pack';
    let kind = requestedKind;
    let encounterTypeRoll = null;
    let questTerminal = null;

    if (requestedKind === 'quest_terminal') {
        assert(typeof test.questId === 'string' && test.questId.length > 0, 'Quest-terminal spawn requires a questId');
        const activeQuest = findQuestById(state, test.questId);
        assert(activeQuest?.status === 'in_progress', 'Quest-terminal spawn requires an in-progress quest');
        assert(!activeQuest.objectiveResolution, 'Quest objective is already secured');

        const lockedThreat = activeQuest.seed?.terminalThreat;
        assert(
            lockedThreat && ['normal_pack', 'elite', 'elite_escort', 'boss'].includes(lockedThreat.kind),
            'Quest has no supported locked terminal threat'
        );
        assert(Number.isInteger(lockedThreat.zone) && ZONES[lockedThreat.zone], 'Quest terminal threat has an invalid zone');
        assert(activeQuest.terminalThreat && activeQuest.terminalThreat.resolved !== true, 'Quest terminal threat has already been resolved');
        assert(test.zone === undefined || test.zone === lockedThreat.zone, 'Quest-terminal spawn zone does not match locked threat zone');

        kind = lockedThreat.kind;
        test = { ...test, zone: lockedThreat.zone, encounterId: test.encounterId || `quest-terminal-${activeQuest.id}` };
        questTerminal = { questId: activeQuest.id, kind: lockedThreat.kind, zone: lockedThreat.zone };
    }

    /*
     * Combat difficulty determines enemy levels. Treasure Matrices
     * snapshot their power from the regional equipment reference at
     * grant time, so harder encounters never inflate gear directly.
     */
    const baseLevel = zoneBaseLevel(state, test.zone);
    const crewLevel = Number(state.crew?.level || 1);

    if (kind === 'elite_escort') {
        const specialistRoles = ['archer', 'mender', 'hexer', 'buffer'];
        const escortCount = test.zone <= 2 ? 1 : 2;
        const zoneLevels = zoneMobLevels(test.zone, baseLevel);
        const eliteLevel = Math.max(
            zoneEliteLevels(test.zone, baseLevel).mid,
            crewLevel
        );
        const builtFoes = [{ role: 'elite', level: eliteLevel }];
        const usedRoles = new Set();

        for (let i = 0; i < escortCount; i++) {
            const pool = specialistRoles.filter(r => !usedRoles.has(r));
            const chosenRole = pool[roll(state, pool.length) - 1];
            usedRoles.add(chosenRole);
            builtFoes.push({ role: chosenRole, level: zoneLevels[Math.min(i, zoneLevels.length - 1)] });
        }

        kind = 'declared';
        test = { ...test, foes: builtFoes };
    }

    if (requestedKind === 'wild') {
        assert(Number.isInteger(test.zone) && ZONES[test.zone], `Unknown zone: ${test.zone}`);
        const siteAffinity = test.siteAffinity || 'ordinary';
        assert(['ordinary', 'ruin', 'barrow', 'lair'].includes(siteAffinity), `Unsupported wild site affinity: ${siteAffinity}`);

        encounterTypeRoll = roll(state, 100);
        const eliteChance = siteAffinity === 'ordinary'
            ? Math.min(15, 10 + test.zone)
            : Math.min(30, 10 + test.zone + 15);
        kind = encounterTypeRoll <= eliteChance ? 'elite' : 'normal_pack';
    }

    const bracketNames = ['low', 'mid', 'high'];
    let spawned;

    if (kind === 'declared') {
        assert(Number.isInteger(test.zone) && ZONES[test.zone], `Unknown zone: ${test.zone}`);
        assert(Array.isArray(test.foes) && test.foes.length > 0, 'Declared encounter needs at least one foe');

        const allowed = new Set(['brute', 'archer', 'mender', 'hexer', 'buffer', 'elite', 'boss']);
        const id = test.encounterId || `declared-z${test.zone}`;
        const foes = test.foes.map((entry, index) => {
            assert(entry && allowed.has(entry.role), `Unsupported declared foe role at index ${index}`);
            int(entry.level, `foes[${index}].level`, 1);
            const foe = createFoe({ id: `${id}-${entry.role}-${index + 1}`, level: entry.level, role: entry.role });

            if (entry.role === 'elite' || entry.role === 'boss') {
                const passiveRoll = roll(state, 4);
                foe.passive = PASSIVES[passiveRoll];
                foe.passiveRoll = passiveRoll;
                foe.passiveStacks = 0;
                foe.nextTelegraph = null;
                if (entry.role === 'boss') foe.reinforcementsCalled = false;
            }
            return foe;
        });

        const rewards = {
            kind: 'declared',
            resolved: false,
            treasureSource: foes.some(foe => foe.role === 'boss')
                ? 'boss'
                : foes.some(foe => foe.role === 'elite')
                    ? 'elite'
                    : null
        };

        spawned = {
            ok: true,
            encounter: {
                id, status: 'active', turn: 0, zone: test.zone, type: 'declared',
                enemyTier: zoneTierFromBaseLevel(baseLevel), foes,
                packDropRoll: null, curiosityRoll: null, rumorRoll: null, lootSeed: null, questSeed: null,
                rewards, used: { stun: false, stunCount: 0, icePatch: false, icePatchCount: 0, surge: false }, hexStacks: {}, exposed: 0
            },
            rewards
        };
    } else if (kind === 'normal_pack') {
        assert(test.bracket === undefined || bracketNames.includes(test.bracket), 'Invalid locked normal-pack bracket');
        assert(test.composition === undefined || PACK_COMPOSITIONS[test.composition], 'Invalid locked normal-pack composition');

        const bracketRoll = test.bracket === undefined
            ? roll(state, bracketNames.length)
            : bracketNames.indexOf(test.bracket) + 1;
        const sizeRoll = test.composition === undefined
            ? roll(state, 10)
            : null;
        const compositionRoll = test.composition === undefined
            ? packSizeOffsetForRoll(test.zone, sizeRoll) + roll(state, 6) - 1
            : test.composition;

        const tactic = test.tactic || 'none';
        const tacticDef = packTacticDefinition(tactic);

        spawned = spawnNormalPack({
            zone: test.zone,
            bracket: bracketNames[bracketRoll - 1],
            composition: compositionRoll,
            encounterId: test.encounterId || `normal-pack-z${test.zone}`,
            baseLevel
        });
        spawned.encounter.composition = compositionRoll;
        spawned.encounter.packTactic = { id: tactic, label: tacticDef.label, description: tacticDef.description };
        spawned.encounter.spawnRolls = { encounterTypeRoll, bracketRoll, sizeRoll, compositionRoll, tactic };
    } else {
        assert(ZONES[test.zone], `Unknown zone: ${test.zone}`);
        assert(kind === 'elite' || kind === 'boss', `Unsupported encounter type: ${kind}`);

        const passiveRoll = roll(state, 4);
        const passive = PASSIVES[passiveRoll];
        const bracketRoll = kind === 'elite' ? roll(state, 2) : null;
        const bracket = kind === 'elite' ? (bracketRoll === 1 ? 'mid' : 'high') : null;
        const level = kind === 'elite'
            ? Math.max(zoneEliteLevels(test.zone, baseLevel)[bracket], crewLevel)
            : Math.max(zoneBossLevel(test.zone, baseLevel), crewLevel + 1);
        const id = test.encounterId || `${kind}-z${test.zone}`;

        const foe = {
            ...createFoe({ id: `${id}-${kind}`, level, role: kind }),
            passive, passiveStacks: 0, nextTelegraph: null,
            reinforcementsCalled: kind === 'boss' ? false : undefined
        };

        const encounterRewards = {
            kind,
            baseKillXp: mobStats(level, kind).xpBase,
            treasureSource: kind,
            resolved: false
        };

        spawned = {
            ok: true,
            encounter: {
                id, status: 'active', turn: 0, zone: test.zone, type: kind, bracket,
                enemyTier: enemyTier(level), foes: [foe],
                packDropRoll: null, curiosityRoll: null, rumorRoll: null, lootSeed: null, questSeed: null,
                rewards: encounterRewards,
                used: { stun: false, stunCount: 0, icePatch: false, icePatchCount: 0, surge: false }, hexStacks: {}, exposed: 0,
                spawnRolls: { encounterTypeRoll, passiveRoll, bracketRoll }
            },
            rewards: encounterRewards
        };
    }

    if (questTerminal) {
        const linkedQuest = findQuestById(state, questTerminal.questId);
        assert(linkedQuest?.status === 'in_progress', 'Spawn lost its linked quest');
        linkedQuest.terminalThreat.revealed = true;
        linkedQuest.terminalThreat.resolved = false;
        linkedQuest.terminalThreat.encounterId = spawned.encounter.id;
        linkedQuest.seed.terminalThreat.encounterId = spawned.encounter.id;
        spawned.encounter.questTerminal = {
            questId: questTerminal.questId,
            kind: questTerminal.kind,
            zone: questTerminal.zone
        };
    }

    // Ordinary spawns are discoveries first; the player chooses when to engage.
    if (!questTerminal) spawned.encounter.status = 'spotted';

    state.zone = test.zone;
    state.encounter = spawned.encounter;
    validate(state);
    return { ...spawned, rngState: state.rngState, state };
}

/*
 * Rumor templates establish a local claim and destination, not a fixed
 * landmark repeated across every zone. The saved zone geography guides
 * how the narrator describes the place. Arrival still resolves the
 * claim through the locked rumor inquiry; this catalog grants no quest,
 * encounter, loot, or guaranteed point of interest.
 */
const ZONE_RUMOR_TEMPLATES = [
    {
        id: 'night-activity',
        place: 'Outlying spot',
        claim: 'Strange lights, smoke, or voices were noticed out beyond the usual paths after dark.'
    },
    {
        id: 'dropped-goods',
        place: 'Side track',
        claim: 'Unclaimed supplies, a ditched pack, or drag-marks were spotted off a side track.'
    },
    {
        id: 'wildlife-shift',
        place: 'Quiet stretch',
        claim: 'Local animals, birds, or livestock have been spooking away from a nearby stretch of country.'
    },
    {
        id: 'recent-trespass',
        place: 'Outskirts',
        claim: 'Someone—or something—has been cutting across local ground where nobody usually goes.'
    },
    {
        id: 'exposed-find',
        place: 'Washed-out ground',
        claim: 'Weather, runoff, or digging recently uncovered something unusual off the main route.'
    },
    {
        id: 'odd-noise',
        place: 'Back-country',
        claim: 'Locals have been hearing an odd hum, rattle, or metallic noise carrying from nearby.'
    },
    {
        id: 'stray-trail',
        place: 'Overgrown shortcut',
        claim: 'Freshly cleared brush or makeshift markers have appeared along a forgotten shortcut.'
    }
];

const RUMOR_DELIVERIES = {
    overland: [
        'overheard_pair',
        'overheard_pair',
        'offhand_warning',
        'roadside_notice',
        'casual_remark'
    ],
    settlement: [
        'overheard_chatter',
        'overheard_chatter',
        'posted_notice',
        'offhand_complaint'
    ]
};

function openZoneRumors(state, zone = state.zone) {
    return Object.values(state.leads || {}).filter(lead =>
        lead?.kind === 'rumor' &&
        lead.status === 'known' &&
        lead.testOnly !== true &&
        Number(state.places?.[lead.targetId]?.zone) === zone
    );
}

function pickZoneRumor(state, channel = 'overland') {
    const open = openZoneRumors(
        state,
        state.zone
    );

    /*
     * The System determines how many simultaneous rumors the
     * crew can pursue. Capacity does not manufacture additional
     * discoveries or bypass the finite regional destination pool.
     */
    const capacity = concurrentRumorCapacity(
        state.crew
    );

    if (open.length >= capacity) {
        return null;
    }

    /*
     * A finite regional map cannot produce unlimited off-map rumors.
     * Probe on an isolated RNG holder: availability checks must not
     * advance the live campaign RNG or change the selected destination.
     * pickRumorTargetNode() only reads world/journal/lead records.
     */

    const regionMap = state.world?.zones?.[state.zone]?.regionMap;
    if (regionMap?.version === 2) {
        const probe = { ...state };
        if (!pickRumorTargetNode(probe, state.zone)) return null;
    }

    const usedIds = new Set(open.map(lead => lead.templateId).filter(Boolean));
    const fresh = ZONE_RUMOR_TEMPLATES.filter(entry => !usedIds.has(entry.id));
    const pool = fresh.length > 0 ? fresh : ZONE_RUMOR_TEMPLATES;
    const template = pool[roll(state, pool.length) - 1];

    const deliveryPool = RUMOR_DELIVERIES[channel] || RUMOR_DELIVERIES.overland;
    const delivery = deliveryPool[roll(state, deliveryPool.length) - 1];

    return { template, delivery };
}

function ensureWorldLocation(state) {
    state.places ||= {};
    state.leads ||= {};

    state.currentLocationId ||= routeNodeId(state.zone, 'outpost');

    const settlement = Object.values(
        state.world?.settlements || {}
    ).find(entry =>
        entry.locationId === state.currentLocationId
    );

    state.places[state.currentLocationId] ||= {
        id: state.currentLocationId,
        label: settlement?.label || state.currentLocationId,
        zone: settlement?.zone || state.zone,
        ...(settlement ? { settlementId: settlement.id } : {}),
        kind: settlement ? 'settlement' : 'place'
    };

    return state.currentLocationId;
}

function routeNodeId(zone, place) {
    return place === 'outpost'
        ? `outpost-z${zone}`
        : `place-z${zone}-${place}`;
}

function journeyLegs(journey) {
    if (Array.isArray(journey.legs)) return journey.legs;

    // Beta starts from reset state. Legacy path-only journeys cannot be
    // safely reconstructed without their originally saved route edges.
    assert(
        Array.isArray(journey.legs),
        'Journey is missing its saved route legs'
    );
    return journey.legs;
}

function positionAfterSegments(legs, completed) {
    let remaining = completed;
    for (const leg of legs) {
        const distance = Math.abs(leg.endOffset - leg.startOffset);
        if (remaining < distance) {
            const direction = Math.sign(leg.endOffset - leg.startOffset);
            return {
                fromId: leg.fromId,
                toId: leg.toId,
                length: leg.length,
                offset: leg.startOffset + direction * remaining
            };
        }
        remaining -= distance;
        if (remaining === 0) {
            return {
                nodeId: leg.endOffset === 0 ? leg.fromId : leg.toId
            };
        }
    }
    assert(remaining === 0, 'Journey progress exceeds its route');
    const last = legs.at(-1);
    return last ? {
        nodeId: last.endOffset === 0 ? last.fromId : last.toId
    } : null;
}

function shortestRoute(state, destinationId) {
    /*
     * Routes are saved world facts. Include regional map links (length 1)
     * and border-to-next-settlement crossings (length 3) so quests and
     * zone transitions remain reachable from any node on the regional map.
     */
    const edges = (state.routeEdges || []).filter(edge =>
        Number.isInteger(edge.length) && edge.length > 0
    );

    const regionMap = state.world?.zones?.[state.zone]?.regionMap;
    if (regionMap?.nodes) {
        const seenRegionEdges = new Set();
        const nextZone = state.world?.zones?.[state.zone + 1];
        const nextSettlementId = nextZone
            ? state.world?.settlements?.[nextZone.primarySettlementId]?.locationId
            : null;

        for (const node of Object.values(regionMap.nodes)) {
            for (const exitId of node.exits || []) {
                const key = [node.id, exitId].sort().join('--');
                if (seenRegionEdges.has(key)) continue;
                seenRegionEdges.add(key);
                edges.push({ fromId: node.id, toId: exitId, length: 1, kind: 'region_road' });
            }
            if (node.kind === 'border' && nextSettlementId) {
                edges.push({
                    fromId: node.id,
                    toId: nextSettlementId,
                    length: 3,
                    kind: 'zone_transition'
                });
            }
        }
    }


    function fromNode(originId) {
        const distances = new Map([[originId, 0]]);
        const previous = new Map();
        const visited = new Set();

        while (true) {
            let current = null;
            let best = Infinity;
            for (const [id, distance] of distances) {
                if (!visited.has(id) && distance < best) {
                    current = id;
                    best = distance;
                }
            }
            if (current === null || current === destinationId) break;
            visited.add(current);
            for (const edge of edges) {
                const neighbor = edge.fromId === current
                    ? edge.toId
                    : edge.toId === current ? edge.fromId : null;
                if (!neighbor) continue;
                const candidate = best + edge.length;
                if (candidate < (distances.get(neighbor) ?? Infinity)) {
                    distances.set(neighbor, candidate);
                    previous.set(neighbor, current);
                }
            }
        }

        if (!distances.has(destinationId)) return null;
        const path = [destinationId];
        while (path[0] !== originId) {
            const parent = previous.get(path[0]);
            if (!parent) return null;
            path.unshift(parent);
        }
        const legs = path.slice(1).map((toId, index) => {
            const fromId = path[index];
            const length = edges.find(edge =>
                (edge.fromId === fromId && edge.toId === toId) ||
                (edge.fromId === toId && edge.toId === fromId)
            )?.length;
            assert(Number.isInteger(length), 'Route edge has no length');
            return { fromId, toId, length, startOffset: 0, endOffset: length };
        });
        return { totalSegments: distances.get(destinationId), path, legs };
    }

    let position = state.currentPosition;
    if (!position && state.currentJourney) {
        position = positionAfterSegments(
            journeyLegs(state.currentJourney),
            state.currentJourney.completedSegments
        );
    }
    position ||= {
        nodeId:
            state.currentLocationId ||
            routeNodeId(state.zone, 'outpost')
    };

    // A position exactly at an edge endpoint is a node, not a partial leg.
    if (!position.nodeId && position.offset <= 0) {
        position = { nodeId: position.fromId };
    } else if (
        !position.nodeId &&
        position.offset >= position.length
    ) {
        position = { nodeId: position.toId };
    }

    if (position.nodeId) {

        const route = fromNode(position.nodeId);
        return route && {
            ...route,
            originId: position.nodeId,
            destinationId
        };
    }

    // From partway along an edge, compare continuing forward with
    // doubling back. Both options include the remaining route.
    const options = [
        {
            endpoint: position.fromId,
            partial: {
                ...position,
                startOffset: position.offset,
                endOffset: 0
            }
        },
        {
            endpoint: position.toId,
            partial: {
                ...position,
                startOffset: position.offset,
                endOffset: position.length
            }
        }
    ];
    const candidates = options.map(option => {
        const onward = fromNode(option.endpoint);
        if (!onward) return null;
        return {
            originId: position.fromId,
            destinationId,
            path: onward.path,
            legs: [option.partial, ...onward.legs],
            totalSegments:
                Math.abs(option.partial.endOffset - position.offset) +
                onward.totalSegments
        };
    }).filter(Boolean);

    return candidates.sort((a, b) =>
        a.totalSegments - b.totalSegments
    )[0] || null;
}

function recordCrewKnowledge(state, entry) {
    state.discoveries ||= {};

    assert(
        state.discoveries &&
        typeof state.discoveries === 'object' &&
        !Array.isArray(state.discoveries),
        'state.discoveries must be an object'
    );

    assert(
        typeof entry.id === 'string' &&
        entry.id.length > 0,
        'Crew knowledge record requires a stable ID'
    );

    // Arrival may be processed again after reload. Keep its original record.
    if (state.discoveries[entry.id]) {
        return state.discoveries[entry.id];
    }

    const record = {
        id: entry.id,
        kind: entry.kind,
        knowledgeType: entry.knowledgeType,
        certainty: entry.certainty,
        summary: entry.summary,
        source: clone(entry.source),
        learnedAtLocationId: entry.learnedAtLocationId,
        learnedAtZone: entry.learnedAtZone
    };

    assert(
        typeof record.kind === 'string' &&
        typeof record.knowledgeType === 'string' &&
        typeof record.certainty === 'string' &&
        typeof record.summary === 'string' &&
        record.summary.length > 0,
        'Crew knowledge record is incomplete'
    );

    assert(
        record.source &&
        typeof record.source.id === 'string' &&
        record.source.id.length > 0,
        'Crew knowledge record requires a stable source reference'
    );

    state.discoveries[record.id] = record;
    return record;
}

function resolveArrivedRumors(stateInput) {
    /*
     * Arrival establishes a rumor's opening scene, not a complete search.
     * Reuse the existing locked inquiry and quest-generation mechanics.
     * This first integration deliberately retains the existing outcome table;
     * Elite encounters and local exploration need separate outcome contracts.
     *
     * A genuine hook can be discovered while another quest occupies the slot.
     * Preserve its locked inquiry and issuer, then offer it on a later saved
     * operation while the crew is still here and the quest slot is available.
     * Never reroll the rumor merely because its offer had to wait.
     */
    let state = stateInput;
    const packets = [];
    const resolutions = [];

    if (
        state.currentJourney ||
        !state.currentLocationId ||
        ['active', 'spotted'].includes(state.encounter?.status)
    ) {
        return { state, packets, resolutions };
    }

    const leadIds = Object.values(state.leads || {})
        .filter(lead =>
            lead?.kind === 'rumor' &&
            lead.status === 'known' &&
            lead.targetType === 'place' &&
            lead.targetId === state.currentLocationId &&
            (
                lead.testOnly !== true ||
                lead.arrivalTest === true
            )

        )
        .map(lead => lead.id);

    if (leadIds.length === 0) {
        return { state, packets, resolutions };
    }

    state = clone(state);

    for (const leadId of leadIds) {
        let lead = state.leads[leadId];
        const place = state.places?.[lead.targetId];

        assert(place, 'Arrived rumor destination is missing');

        let arrival = lead.arrivalResolution;

        if (!arrival) {
            const issuer = questIssuerSettlement(state);
            state.inquiries ||= {};
            const key = `rumor:${leadId}`;
            let record = state.inquiries[key];

            if (record) {
                assert(
                    record.type === 'rumor' &&
                    record.zone === state.zone &&
                    Number.isInteger(record.roll) &&
                    record.roll >= 1 &&
                    record.roll <= 10,
                    `Invalid locked inquiry: ${key}`
                );
            } else {
                const regionMap = state.world?.zones?.[state.zone]?.regionMap;
                const mapNode = regionMap?.nodes?.[place.id] || null;
                const nodeHasInstance = Boolean(mapNode?.instanceId || place.instanceId);
                let value;
                let result;

                if (
                    regionMap?.version === 2 &&
                    mapNode &&
                    mapNode.seededEvent &&
                    mapNode.seededEvent !== 'dungeon_clue' &&
                    !mapNode.seededConsumed
                ) {

                    const seeded = mapNode.seededEvent;
                    mapNode.seededConsumed = true;

                    if (seeded === 'hidden_instance' && !nodeHasInstance) {
                        value = 8;
                        result = 'hidden_instance';
                    } else if (seeded === 'hidden_cache') {
                        value = 5;
                        result = 'hidden_cache';
                    } else if (seeded === 'quest_hook') {
                        value = 10;
                        result = 'genuine_unclaimed_quest_or_dungeon_hook';
                    } else {
                        value = roll(state, 3);
                        result = value <= 2
                            ? 'travelogue_flub_benign_oddity'
                            : 'already_cleared_by_other_immortals';
                    }
                } else {
                    value = roll(state, 10);
                    result =
                        value <= 2 ? 'travelogue_flub_benign_oddity' :
                        value === 3 ? 'already_cleared_by_other_immortals' :
                        value <= 6 ? 'hidden_cache' :
                        value <= 8 ? (nodeHasInstance ? 'genuine_unclaimed_quest_or_dungeon_hook' : 'hidden_instance') :
                        'genuine_unclaimed_quest_or_dungeon_hook';
                }

                record = {
                    id: leadId,
                    type: 'rumor',
                    zone: state.zone,
                    roll: value,
                    result,
                    lootSeed: null,
                    questSeed: result === 'genuine_unclaimed_quest_or_dungeon_hook'
                        ? { source: 'rumor', roll: value, result }
                        : null,
                    questSeedConsumed: false
                };
                state.inquiries[key] = record;
            }

            arrival = {
                locationId: place.id,
                zone: state.zone,
                settlementId: issuer.id,
                finding: record.result,
                announced: false
            };

            if (record.result === 'hidden_cache') {
                arrival.cache = rollChestLoot(state, state.zone, leadId, 'rumor_cache');
                const mapNode = state.world?.zones?.[state.zone]?.regionMap?.nodes?.[place.id];
                if (mapNode) mapNode.featureNote = 'Rumor Cache';
            } else if (record.result === 'hidden_instance') {
                const created = createHiddenInstance(state, state.zone, leadId, { anchorNodeId: place.id });
                arrival.hiddenInstance = {
                    id: created.id,
                    entranceId: created.entranceId,
                    label: created.label
                };
            }

            lead.arrivalResolution = arrival;
        }

        const isQuestHook =
            arrival.finding ===
                'genuine_unclaimed_quest_or_dungeon_hook';

        let offeredQuest = null;

        if (isQuestHook) {
            const offered = resolveQuestSeed({
                state,
                inquiryId: leadId,
                zone: arrival.zone,
                settlementId: arrival.settlementId
            });

            state = offered.state;
            offeredQuest = offered.created
                ? offered.quest
                : null;

            lead = state.leads[leadId];
            arrival = lead.arrivalResolution;
        }

        lead.status = 'investigated';
        lead.finding = arrival.finding;

        recordCrewKnowledge(state, {
            id: `knowledge-rumor-arrival-${lead.id}`,
            kind: 'rumor_resolution',
            knowledgeType: 'observation',
            certainty: 'engine_established',
            summary:
                `The crew learned that this rumor resolved as ` +
                `${arrival.finding.replaceAll('_', ' ')}.`,
            source: {
                id: lead.id,
                type: 'rumor'
            },
            learnedAtLocationId: place.id,
            learnedAtZone: arrival.zone
        });

        const shouldAnnounce =
            arrival.announced !== true ||
            Boolean(offeredQuest);

        if (!shouldAnnounce) continue;

        const lines = [
            'AUTHORITATIVE RUMOR ARRIVAL RESULT.',
            `Destination: ${place.label}.`
        ];

        if (offeredQuest) {
            lines.push(
                questOfferNarrationPacket(offeredQuest, state),
                'The offer remains unaccepted. Leave acceptance to the player.'
            );
        } else if (arrival.finding === 'hidden_cache' && arrival.cache) {
            lines.push(
                '* **RUMOR PAYOFF: HIDDEN CACHE FOUND!**',
                'The rumor panned out—the crew located the stashed goods or hidden cache here.',
                'The contents below are ALREADY added to saved state. Do not add extra coin, gear, traps, or combat.',
                ...chestLootNarrationLines(arrival.cache)
            );
        } else if (arrival.finding === 'hidden_instance' && arrival.hiddenInstance) {
            lines.push(
                '* **RUMOR PAYOFF: HIDDEN INSTANCE DISCOVERED!**',
                'The rumor led straight to a concealed one-time delve site right here. Its entrance is now open on the regional map.',
                'Do NOT enter the site, start combat, or grant loot automatically—leave entering or saving it for later to the crew.'
            );
        } else if (
            arrival.finding === 'travelogue_flub_benign_oddity'
        ) {
            lines.push(
                'The claim resolves as a mistaken travelogue or benign oddity.',
                'Give the visit a modest, setting-appropriate explanation or',
                'point of interest. Do not add encounters, hidden loot, quest',
                'items, mechanically consequential lore, or another quest.',
                'Make it clear that this particular rumor is concluded; the',
                'crew need not keep searching to unlock an undisclosed reward.'
            );
        } else if (
            arrival.finding === 'already_cleared_by_other_immortals'
        ) {
            lines.push(
                'Other immortals have already cleared the subject of this rumor.',
                'Describe visible evidence consistent with that result.',
                'This rumor is concluded and has no remaining reward or threat.',
                'Do not imply that the crew must search harder to find its content.'
            );
        } else {
            throw new Error(
                `Unsupported arrived rumor finding: ${arrival.finding}`
            );
        }

        if (arrival.finding !== 'hidden_cache') {
            lines.push(
                'Arrival does not automatically search hidden areas, enter a site, start combat, acquire objects, or grant rewards.',
                'The protagonists may stay, leave, or interact through the fiction.'
            );
        }

        arrival.announced = true;


        packets.push(lines.join('\n'));
        resolutions.push({
            leadId,
            destinationId: place.id,
            finding: arrival.finding,
            questId: offeredQuest?.id || null
        });

    }

    return { state, packets, resolutions };
}

/*
 * The narrator supplies presentation only after the crew reaches a
 * saved instance. The engine supplies the ID and owns its topology,
 * encounters, clearance, and rewards. A theme cannot rewrite those facts.
 */
function resolveFoeNames(test) {
    const state = clone(test.state);
    const encounter = state.encounter;
    const unchanged = () => ({
        ok: true, created: false, action: 'foe_names', state
    });

    // A delayed naming reply must never rename another encounter.
    if (
        !encounter ||
        encounter.id !== test.encounterId ||
        encounter.status !== 'spotted' ||
        encounter.turn !== 0 ||
        !test.names ||
        typeof test.names !== 'object' ||
        Array.isArray(test.names)
    ) return unchanged();

    const sameSlot = foe =>
        Number.isInteger(test.replySlot) &&
        foe.identitySlot === test.replySlot;

    const used = new Set(
        encounter.foes
            .filter(foe => foe.identity && !sameSlot(foe))
            .map(foe => foe.identity.toLowerCase())
    );

    const forbidden = /^(?:brute|bruiser|archer|skirmisher|mender|hexer|buffer|protector|elite|boss|opponent|short descriptive identity)(?:\s+\d+)?$/i;
    let changed = false;

    encounter.foes.forEach((foe, index) => {
        if (foe.identity && !sameSlot(foe)) return;

        const raw = test.names[String(index + 1)];
        if (typeof raw !== 'string') return;

        const name = raw.trim().replace(/\s+/g, ' ');
        if (
            name.length < 3 || name.length > 60 ||
            /[<>\r\n]/.test(raw) ||
            forbidden.test(name) ||
            used.has(name.toLowerCase())
        ) return;

        used.add(name.toLowerCase());
        if (foe.identity === name) return;

        foe.identity = name;
        if (Number.isInteger(test.replySlot)) {
            foe.identitySlot = test.replySlot;
        }
        changed = true;
    });

    if (!changed) return unchanged();

    // Copy presentation fields only. Never replace a retry blueprint
    // with a potentially modified live combat encounter.
    function synchronize(blueprint) {
        if (blueprint?.id !== encounter.id) return;

        for (const saved of blueprint.foes || []) {
            const liveFoe = encounter.foes.find(foe => foe.id === saved.id);
            if (!liveFoe?.identity) continue;
            saved.identity = liveFoe.identity;
            if (Number.isInteger(liveFoe.identitySlot)) {
                saved.identitySlot = liveFoe.identitySlot;
            }
        }
    }

    if (encounter.instanceId) {
        const room = state.instances?.[encounter.instanceId]
            ?.rooms?.[encounter.instanceRoomId];
        synchronize(room?.encounterBlueprint);
    }

    if (encounter.outdoorNodeId) {
        const node = state.world?.zones?.[encounter.zone]
            ?.regionMap?.nodes?.[encounter.outdoorNodeId];
        synchronize(node?.outdoorElite?.encounterBlueprint);
    }

    if (encounter.questTerminal?.questId) {
        const quest = findQuestById(state, encounter.questTerminal.questId);
        synchronize(quest?.terminalThreat?.encounterBlueprint);
    }

    return { ok: true, created: true, action: 'foe_names', state };
}

function sanitizeNarrativeField(value, maxLen) {
    const cleaned = String(value ?? '')
        .replace(/[\r\n]+/g, ' ')
        .replace(/[<>]/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim();

    if (cleaned.length <= maxLen) return cleaned;

    const cut = cleaned.slice(0, maxLen);
    const lastSpace = cut.lastIndexOf(' ');
    return (
        lastSpace >= Math.floor(maxLen * 0.6)
            ? cut.slice(0, lastSpace)
            : cut
    ).trim();
}

function resolveInstanceTheme(test) {
    assert(
        test.state && typeof test.state === 'object',
        'Instance theme requires saved state'
    );

    const state = clone(test.state);
    const instance = state.instances?.[test.instanceId];

    assert(instance, 'Unknown instance theme target');

    const crewIsHere =
        state.zone === instance.zone &&
        state.currentLocationId === instance.entranceId &&
        !state.currentJourney &&
        (
            state.activeInstanceId === instance.id ||
            !state.activeInstanceId
        );

    assert(
        crewIsHere,
        'Reach this instance entrance before naming it'
    );

    const sameSlotSwipe =
        Number.isInteger(test.replySlot) &&
        instance.presentation?.establishedAtSlot === test.replySlot;

    if (instance.presentation?.established === true && !sameSlotSwipe) {
        return {
            ok: true,
            created: false,
            action: 'theme',
            instanceId: instance.id,
            presentation: clone(instance.presentation),
            state
        };
    }

    const names = test.names;
    const allowedKeys = new Set(['name', 'kind', 'atmosphere', 'rooms']);

    assert(
        names && typeof names === 'object' &&
        !Array.isArray(names) &&
        ['name', 'kind', 'atmosphere'].every(key => key in names) &&
        Object.keys(names).every(key => allowedKeys.has(key)),
        'Instance theme requires name, kind, atmosphere, and optional rooms'
    );

    const themeLimits = {
        name: 100,
        kind: 180,
        atmosphere: 400
    };

    const cleaned = {};
    for (const key of ['name', 'kind', 'atmosphere']) {
        assert(
            typeof names[key] === 'string',
            `Invalid instance ${key}`
        );
        cleaned[key] = sanitizeNarrativeField(names[key], themeLimits[key]);
        assert(
            cleaned[key].length >= 3,
            `Invalid instance ${key}`
        );
    }

    // Room names are intentionally unused (fog-of-war + lean JSON); ignore any legacy rooms key.

    const nextName = cleaned.name;
    const nextKind = cleaned.kind;
    const nextAtmosphere = cleaned.atmosphere;

    if (
        sameSlotSwipe &&
        instance.presentation.name === nextName &&
        instance.presentation.kind === nextKind &&
        instance.presentation.atmosphere === nextAtmosphere
    ) {
        return {
            ok: true,
            created: false,
            action: 'theme',
            instanceId: instance.id,
            presentation: clone(instance.presentation),
            state
        };
    }

    instance.presentation = {
        established: true,
        name: nextName,
        kind: nextKind,
        atmosphere: nextAtmosphere,
        ...(Number.isInteger(test.replySlot) ? { establishedAtSlot: test.replySlot } : {})
    };

    // Keep the entrance's saved place label consistent with the map.
    const entrance = state.places?.[instance.entranceId];
    assert(
        entrance?.instanceId === instance.id,
        'Instance entrance place is missing'
    );

    instance.label = instance.presentation.name;
    entrance.label = instance.presentation.name;

    return {
        ok: true,
        created: true,
        action: 'theme',
        instanceId: instance.id,
        presentation: clone(instance.presentation),
        state
    };
}
function refreshInstanceStatus(instance) {
    const rooms = Object.values(instance.rooms || {});
    const threatsCleared = rooms
        .filter(room => room.threat)
        .every(room => room.threatStatus === 'cleared');
    const chestsOpened = rooms
        .filter(room => room.chest)
        .every(room => room.chest.opened === true);

    instance.status = threatsCleared && chestsOpened
        ? 'exhausted'
        : 'open';

    return instance.status;
}

/*
 * A room encounter is created once and then owned by the room. The global
 * state.encounter is only the currently active presentation of that saved
 * room threat. Re-entry restores the original locked encounter instead of
 * rolling a new one.
 */
function ensureInstanceRoomEncounter(state, instance, room) {
    if (!room.threat || room.threatStatus === 'cleared') {
        return null;
    }

    if (room.encounterBlueprint) {
        assert(
            room.encounterId === room.encounterBlueprint.id &&
            room.encounterBlueprint.instanceId === instance.id &&
            room.encounterBlueprint.instanceRoomId === room.id,
            'Saved room encounter does not match its instance room'
        );

        state.encounter = clone(room.encounterBlueprint);
        state.encounter.status = 'spotted';

        // The blueprint owns the locked opponent roster, not permanent
        // quest ownership. Re-establish ownership from the live journal.
        delete state.encounter.questTerminal;
        delete room.encounterBlueprint.questTerminal;

        const linkedQuest = room.threat?.questId
            ? findQuestById(state, room.threat.questId)
            : null;
        if (
            linkedQuest?.status === 'in_progress' &&
            linkedQuest.terminalThreat?.resolved !== true
        ) {
            state.encounter.questTerminal = {
                questId: linkedQuest.id,
                kind: room.threat.type,
                zone: instance.zone,
                targetId: linkedQuest.targetId
            };
            linkedQuest.terminalThreat.revealed = true;
            linkedQuest.terminalThreat.encounterId = state.encounter.id;
            linkedQuest.terminalThreat.targetId = linkedQuest.targetId;
            if (linkedQuest.seed?.terminalThreat) {
                linkedQuest.seed.terminalThreat.encounterId = state.encounter.id;
            }
            saveQuestToJournal(state, linkedQuest);
            room.encounterBlueprint = clone(state.encounter);
        }

        return state.encounter;
    }

    const threat = room.threat;
    const linkedQuest = threat.questId ? findQuestById(state, threat.questId) : null;
    const linkActiveQuest = Boolean(
        linkedQuest?.status === 'in_progress' &&
        linkedQuest.terminalThreat?.resolved !== true
    );
    const roomEncounterId = `${instance.id}-${room.id}-threat`;

    const spawned = linkActiveQuest
        ? spawnEncounter({
            state,
            zone: instance.zone,
            questId: linkedQuest.id,
            encounterType: 'quest_terminal',
            encounterId: roomEncounterId
        })
        : spawnEncounter({
            state,
            zone: instance.zone,
            encounterType: threat.type,
            bracket: threat.bracket,
            composition: threat.composition,
            tactic: threat.tactic,
            encounterId: roomEncounterId
        });

    state.rngState = spawned.state.rngState;
    state.encounter = spawned.encounter;
    if (linkActiveQuest) {
        const updatedQuest = findQuestById(spawned.state, linkedQuest.id);
        if (updatedQuest) {
            saveQuestToJournal(state, updatedQuest);
            state.encounter.questTerminal ||= {
                questId: updatedQuest.id,
                kind: threat.type,
                zone: instance.zone
            };
            state.encounter.questTerminal.targetId = updatedQuest.targetId;
        }
    }

    const tactic = packTacticDefinition(
        threat.tactic || 'none'
    );

    state.encounter.packTactic = {
        id: tactic.id,
        label: tactic.label,
        description: tactic.description
    };

    state.encounter.status = 'spotted';
    state.encounter.instanceId = instance.id;
    state.encounter.instanceRoomId = room.id;

    room.encounterId = state.encounter.id;
    room.encounterBlueprint = clone(state.encounter);
    room.threatStatus = 'unresolved';

    return state.encounter;
}

function markInstanceRoomThreatCleared(state) {
    const encounter = state.encounter;

    if (
        encounter?.status !== 'cleared' ||
        !encounter.instanceId ||
        !encounter.instanceRoomId
    ) {
        return null;
    }

    const instance = state.instances?.[encounter.instanceId];
    const room = instance?.rooms?.[encounter.instanceRoomId];

    if (!instance || !room || !room.threat) {
        return null;
    }

    assert(
        room.encounterId === encounter.id,
        'Cleared instance encounter does not match its room threat'
    );

    room.threatStatus = 'cleared';
    room.clearedEncounterId = encounter.id;

    /*
     * Wing Elite clears feed the dungeon record so the MSQ merge (pass 4)
     * and future narration can read zone-level dungeon progress without
     * walking instance rooms.
     */
    const dungeon = state.world?.zones?.[instance.zone]?.dungeon;
    if (
        dungeon?.established === true &&
        typeof room.id === 'string' &&
        room.id.endsWith('_elite')
    ) {
        dungeon.wingClearCount = (dungeon.wingClearCount || 0) + 1;
    }

    refreshInstanceStatus(instance);

    return {
        instanceId: instance.id,
        roomId: room.id,
        status: room.threatStatus,
        instanceStatus: instance.status
    };
}

function isInstanceRoomBlocked(instance, room) {
    if (!instance?.rooms || !room) return false;

    const allReqs = room.requiresCleared || [];
    if (allReqs.some(reqId => instance.rooms[reqId]?.threatStatus !== 'cleared')) {
        return true;
    }

    const anyReqs = room.requiresAnyCleared || [];
    if (
        anyReqs.length > 0 &&
        !anyReqs.some(reqId => instance.rooms[reqId]?.threatStatus === 'cleared')
    ) {
        return true;
    }

    const bossStillUnresolved =
        room.id === 'boss_chamber' &&
        room.threatStatus !== 'cleared';

    if (
        bossStillUnresolved &&
        room.requiresClimaxBinding === true &&
        !instance.bossBoundQuestId
    ) {
        return true;
    }

    return false;
}

/*
 * Find the shortest safe path between two rooms in an instance.
 * Intermediate rooms must already be visited and free of unresolved
 * threats so the crew can retrace explored halls without bypassing
 * unexplored rooms or active threats. From an uncleared room, the crew
 * may retreat to a visited room but cannot push into an unvisited room.
 */
function findInstancePath(instance, fromRoomId, targetRoomId) {
    if (!instance?.rooms || !fromRoomId || !targetRoomId) return null;
    if (fromRoomId === targetRoomId) return null;

    const start = instance.rooms[fromRoomId];
    const goal = instance.rooms[targetRoomId];
    if (!start || !goal) return null;

    const queue = [[fromRoomId]];
    const seen = new Set([fromRoomId]);

    while (queue.length > 0) {
        const path = queue.shift();
        const currentId = path[path.length - 1];
        const current = instance.rooms[currentId];

        for (const nextId of current?.exits || []) {
            if (seen.has(nextId)) continue;

            const next = instance.rooms[nextId];
            if (!next) continue;

            if (current.threatStatus === 'unresolved' && !next.visited) continue;
            if (isInstanceRoomBlocked(instance, next)) continue;

            seen.add(nextId);
            const nextPath = [...path, nextId];
            if (nextId === targetRoomId) return nextPath;

            if (next.visited && next.threatStatus !== 'unresolved') {
                queue.push(nextPath);
            }
        }
    }

    return null;
}

/*
 * Instance commands identify one saved user-message event. Their replay
 * returns its locked result before checking the crew's current room.
 * Local movement uses no overland segment or random travel-event roll.
 */
function resolveInstanceAction(test) {
    assert(
        test.state && typeof test.state === 'object',
        'Instance movement requires saved state'
    );
    assert(
        typeof test.stepId === 'string' && test.stepId.length > 0,
        'Instance movement requires a stable message stepId'
    );

    const state = clone(test.state);
    state.instanceSteps ||= {};

    const prior = state.instanceSteps[test.stepId];

    if (prior) {
        assert(
            prior.instanceId === test.instanceId &&
            prior.action === test.action &&
            prior.requestedRoomId === (test.roomId || null),
            'Instance message ID was reused for another action'
        );

        return {
            ok: true,
            created: false,
            ...clone(prior),
            state
        };
    }

    const instance = state.instances?.[test.instanceId];

    assert(instance, 'Unknown saved instance');
    assert(
        instance.zone === state.zone &&
        state.currentLocationId === instance.entranceId &&
        state.currentPosition?.nodeId === instance.entranceId &&
        !state.currentJourney &&
        !['active', 'spotted'].includes(state.encounter?.status),
        'Reach the instance entrance and resolve travel or combat first'
    );

    let room = null;
    let encounter = null;
    let exitedFromRoomId = null;
    let passedThrough = [];
    if (test.action === 'enter') {

        assert(
            !state.activeInstanceId &&
            instance.currentRoomId === null,
            'Already inside an instance'
        );

        state.activeInstanceId = instance.id;
        instance.currentRoomId = 'entrance';
        room = instance.rooms.entrance;
    } else if (test.action === 'move') {
        assert(
            state.activeInstanceId === instance.id &&
            instance.currentRoomId,
            'Enter this instance before moving between rooms'
        );

        room = instance.rooms[test.roomId];

        assert(
            room,
            'The selected instance room is missing'
        );

        for (const requiredId of room.requiresCleared || []) {
            assert(
                instance.rooms[requiredId]?.threatStatus === 'cleared',
                `Clear ${instance.rooms[requiredId]?.label || requiredId} ` +
                    `before entering ${room.label}`
            );
        }

        if (Array.isArray(room.requiresAnyCleared) && room.requiresAnyCleared.length > 0) {
            const anyCleared = room.requiresAnyCleared.some(
                reqId => instance.rooms[reqId]?.threatStatus === 'cleared'
            );
            assert(
                anyCleared,
                `Clear ${room.requiresAnyCleared.map(reqId => instance.rooms[reqId]?.label || reqId).join(' or ')} ` +
                    `before entering ${room.label}`
            );
        }

        const path = findInstancePath(
            instance,
            instance.currentRoomId,
            room.id
        );

        assert(
            path,
            'No explored safe path reaches that room'
        );

        passedThrough = path
            .slice(1, -1)
            .map(id => instance.rooms[id].label);

        instance.currentRoomId = room.id;
    } else if (test.action === 'exit') {

        assert(
            state.activeInstanceId === instance.id &&
            Boolean(instance.currentRoomId),
            'Enter this instance before leaving it'
        );

        exitedFromRoomId = instance.currentRoomId;
        instance.currentRoomId = null;
        state.activeInstanceId = null;

    } else {
        throw new Error(
            `Unsupported instance action: ${test.action}`
        );
    }

    const firstVisit = Boolean(room && !room.visited);

    if (room) {
        room.visited = true;
        encounter = ensureInstanceRoomEncounter(
            state,
            instance,
            room
        );
    }

    if (firstVisit && test.action === 'move') {
        const activeMsq = state.world?.zones?.[state.zone]?.msq;
        if (activeMsq?.status === 'active' && Number(activeMsq.pendingBeatDelay || 0) > 0) {
            activeMsq.pendingBeatDelay -= 1;
        }
    }

    refreshInstanceStatus(instance);
    const outcome = {
        stepId: test.stepId,
        instanceId: instance.id,
        instanceLabel: instance.label,
        action: test.action,
        requestedRoomId: test.roomId || null,
        ...(exitedFromRoomId ? { exitedFromRoomId } : {}),
        ...(passedThrough.length > 0 ? { passedThrough } : {}),
        roomId: room?.id || null,
        roomLabel: room?.label || null,
        roomFeature: room?.feature || null,
        firstVisit,
        status: instance.status,
        roomThreatStatus: room?.threatStatus || 'none',
        chest: room?.chest
            ? {
                id: room.chest.id,
                opened: Boolean(room.chest.opened),
                obstacle: room.chest.obstacle || null
            }
            : null,
        encounter: encounter
            ? {
                id: encounter.id,
                type: encounter.type,
                status: encounter.status,
                roomId: room.id
            }
            : null,
        knownExits: room
            ? room.exits.map(id => {
                const target = instance.rooms[id];
                return {
                    id,
                    visited: Boolean(target.visited),
                    label: target.visited ? target.label : 'Unexplored passage',
                    blocked: isInstanceRoomBlocked(instance, target)
                };
            })
            : []
    };

    state.instanceSteps[test.stepId] = clone(outcome);

    return {
        ok: true,
        created: true,
        ...outcome,
        state
    };
}

/*
 * Manual UI action for opening a saved instance chest once the player
 * is ready in the fiction. Commits loot once via rollChestLoot() and
 * queues a one-way GM handoff.
 */
function resolveInstanceChestOpen(test) {
    assert(
        test.state && typeof test.state === 'object',
        'Opening a chest requires saved state'
    );

    const state = clone(test.state);
    const instance = state.instances?.[test.instanceId];

    assert(instance, 'Unknown saved instance');
    assert(
        state.activeInstanceId === instance.id &&
        instance.currentRoomId,
        'Enter this instance before opening its chest'
    );
    assert(
        !['active', 'spotted'].includes(state.encounter?.status),
        'Resolve or avoid the encounter before opening the chest'
    );

    const room = instance.rooms?.[instance.currentRoomId];

    assert(
        room?.chest && typeof room.chest === 'object',
        'There is no chest in the current room'
    );
    assert(
        room.threatStatus !== 'unresolved',
        'Clear this room’s threat before opening the chest'
    );

    if (room.chest.opened === true) {
        return {
            ok: true,
            created: false,
            action: 'open_chest',
            instanceId: instance.id,
            instanceLabel: instance.label,
            roomId: room.id,
            roomLabel: room.label,
            status: instance.status,
            chest: clone(room.chest),
            loot: clone(room.chest.loot),
            state
        };
    }

    let loot;

    /*
     * The Boss vault pays a guaranteed Rare Matrix plus the existing
     * silver haul. Independent Keystone drops from chests are retired;
     * Keystones are commissioned from Matrices at the Blacksmith.
     */
    if (room.id === 'boss_chamber') {
        loot = rollTreasureFromState(
            state,
            'boss_chest',
            {
                zone: instance.zone,
                sourceId: room.chest.id
            }
        );

        // Presentation compatibility: the vault's guaranteed Matrix uses
        // the same kind-tagged shape as ordinary chest outcomes.
        loot.kind = 'matrix';

        const econTier = zoneEconomicTier(
            state,
            instance.zone
        );

        const haul = (roll(state, 6) + 6) * econTier;

        state.crew.purse =
            int(state.crew.purse, 'crew purse') + haul;

        loot.bossHaul = { silver: haul };
    } else {
        loot = rollChestLoot(
            state,
            instance.zone,
            room.chest.id,
            'instance_chest'
        );
    }

    room.chest.opened = true;
    room.chest.loot = clone(loot);

    refreshInstanceStatus(instance);

    return {
        ok: true,
        created: true,
        action: 'open_chest',
        instanceId: instance.id,
        instanceLabel: instance.label,
        roomId: room.id,
        roomLabel: room.label,
        status: instance.status,
        chest: clone(room.chest),
        loot,
        state
    };
}

function resolveJourneyAction(test) {
    assert(test.state && typeof test.state === 'object',
        'Journey requires saved state');
    const state = clone(test.state);
    ensureWorldLocation(state);

    assert(
        !state.activeInstanceId,
        'Leave the instance before starting overland travel'
    );

    if (test.action === 'cancel') {
        assert(state.currentJourney, 'No journey to cancel');
        const journey = state.currentJourney;
        state.currentPosition = positionAfterSegments(
            journeyLegs(journey),
            journey.completedSegments
        ) || { nodeId: state.currentLocationId };
        state.currentJourney = null;
        return { ok: true, action: 'cancel', journey, state };
    }

    assert(test.action === 'start',
        `Unsupported journey action: ${test.action}`);
    assert(!state.currentJourney,
        'Finish or cancel the current journey first');

    const lead = test.leadId
        ? state.leads?.[test.leadId]
        : null;

    if (test.leadId) {
        assert(
            lead?.status === 'known' &&
            lead.targetType === 'place',
            'Choose a known place lead'
        );
    }

    const destinationId =
        test.destinationId || lead?.targetId;

    assert(
        typeof destinationId === 'string',
        'Journey requires a known lead or settlement destination'
    );

    const settlement = Object.values(
        state.world?.settlements || {}
    ).find(entry => entry.locationId === destinationId);

    const place =
        state.places?.[destinationId] ||
        (settlement
            ? {
                id: settlement.locationId,
                label: settlement.label,
                zone: settlement.zone,
                settlementId: settlement.id,
                kind: 'settlement'
            }
            : null);

    assert(place, 'Journey destination is not recorded');

    state.places ||= {};
    state.places[destinationId] ||= place;

    const route = shortestRoute(state, place.id);

    assert(route, `No known route to ${place.label}`);
    assert(route.totalSegments > 0,
        `Already at ${place.label}; investigate or explore here`);

    state.currentJourney = {
        leadId: lead?.id || null,
        settlementId: settlement?.id || null,
        destinationId: place.id,
        destinationLabel: place.label,
        originId: route.originId,
        route: route.path,
        legs: route.legs,
        totalSegments: route.totalSegments,
        completedSegments: 0,
        status: 'traveling'
    };
    return {
        ok: true,
        action: 'start',
        journey: clone(state.currentJourney),
        state
    };
}

function applyArrivalLocation(state, locationId, outcome) {
    state.world ||= {};
    state.world.settlements ||= {};
    state.places ||= {};

    const settlement = Object.values(
        state.world.settlements
    ).find(entry => entry.locationId === locationId);

    const place = state.places[locationId];

    assert(
        place || settlement,
        `Arrival location is not recorded: ${locationId}`
    );

    const destinationZone = settlement?.zone ?? place.zone;

    assert(
        Number.isInteger(destinationZone) &&
        ZONES[destinationZone],
        `Arrival location has an invalid zone: ${destinationZone}`
    );

    const previousZone = state.zone;

    if (settlement) {
        state.places[locationId] ||= {
            id: locationId,
            label: settlement.label,
            zone: settlement.zone,
            settlementId: settlement.id,
            kind: 'settlement',
            visited: false
        };
    }

    state.places[locationId].visited = true;
    const arrivalMap = state.world.zones?.[destinationZone]?.regionMap;
    if (settlement && arrivalMap?.nodes?.[locationId]) {
        arrivalMap.nodes[locationId].explored = true;
        arrivalMap.settlementReached = true;
    }
    state.zone = destinationZone;
    state.currentLocationId = locationId;
    state.currentPosition = { nodeId: locationId };

    if (previousZone === destinationZone) {
        ensureKnownInstance(state);
    }

    if (previousZone !== destinationZone) {
        if (
            state.gmQuestProposals?.pending &&
            state.gmQuestProposals.pending.zone !== destinationZone
        ) {
            state.gmQuestProposals.pending = null;
        }

        const previousZoneRecord =
            state.world.zones?.[previousZone];

        const nextZoneRecord =
            state.world.zones?.[destinationZone];

        if (
            nextZoneRecord &&
            nextZoneRecord.visited !== true
        ) {
            establishRegionalArrival(
                state,
                previousZone,
                destinationZone
            );
            normalizeChroniclesState(state);
            if (!state.chronicles.pendingDepartureZones.includes(previousZone)) {
                state.chronicles.pendingDepartureZones.push(previousZone);
            }
        }

        // Prepare onward roads without establishing their progression.
        ensureWorldRecords(state);
        outcome.zoneTransition = {
            fromZone: previousZone,
            toZone: destinationZone,
            fromRegion: zoneDisplayName(state, previousZone),
            toRegion: zoneDisplayName(state, destinationZone),
            fromGeography:
                previousZoneRecord?.geography?.description ||
                null,
            toGeography:
                nextZoneRecord?.geography?.description ||
                null,
            transitionFrom:
                nextZoneRecord?.geography?.transitionFrom ||
                null,
            flavor: nextZoneRecord?.flavor
                ? clone(nextZoneRecord.flavor)
                : null,
            populace: clone(zoneSpineBlueprint(state.world, destinationZone).populace)
        };
    }

    return state;
}

function questsForArrival(state, locationId) {
    const journal = ensureQuestJournal(state);

    /*
     * An unfinished field objective belongs to its destination.
     * Only a secured objective makes the issuer location eligible for
     * return processing. Merely passing through the issuer's settlement
     * must not attempt to advance an unrelated unfinished quest.
     */
    return journal.accepted.filter(quest => {
        if (quest?.status !== 'in_progress') return false;

        const returningWithObjective =
            Boolean(quest.objectiveResolution) &&
            ['rescue_person', 'retrieve_item']
                .includes(quest.structureV2?.family);

        const arrivalLocationId = returningWithObjective
            ? quest.turnIn?.locationId
            : quest.destinationId;

        return arrivalLocationId === locationId;
    });
}

function completeQuestArrivalGate(state, outcome, questId) {
    assert(typeof questId === 'string' && questId.length > 0, 'Quest arrival requires an explicit quest ID');
    ensureQuestJournal(state);

    const quest = findQuestById(state, questId);
    assert(quest?.status === 'in_progress', `Arrival requires an in-progress quest: ${questId}`);

    const nextState = completeSelectedQuestArrivalGate(state, outcome, questId);
    const updatedQuest = findQuestById(nextState, questId);
    assert(updatedQuest, `Arrival lost its quest record: ${questId}`);

    saveQuestToJournal(nextState, updatedQuest);
    return nextState;
}

function completeSelectedQuestArrivalGate(state, outcome, questId) {
    let nextState = state;
    ensureQuestJournal(nextState);

    let quest = findQuestById(nextState, questId);
    assert(quest?.status === 'in_progress', `Arrival requires an in-progress quest: ${questId}`);

    outcome.questGates ||= [];
    outcome.questEncounters ||= [];
    outcome.questObjectiveSecuredList ||= [];
    outcome.deliveryReadyList ||= [];

    const family = quest.structureV2?.family;
    const returningWithObjective =
        Boolean(quest.objectiveResolution) && ['rescue_person', 'retrieve_item'].includes(family);

    assert(
        nextState.currentLocationId === (returningWithObjective ? quest.turnIn?.locationId : quest.destinationId),
        `Quest ${quest.id} is not associated with this arrival location`
    );

    if (family === 'retrieve_item' && quest.objectiveResolution) {
        const cargo = quest.discoveries?.find(item => item.id === quest.turnIn?.discoveryId);
        assert(cargo?.kind === 'quest_item' && cargo.state === 'acquired', 'The required item is not secured as quest cargo');

        quest.deliveryReady = true;
        outcome.deliveryReadyList.push({ questId: quest.id, recipient: quest.turnIn.recipient, cargo: cargo.name });
        saveQuestToJournal(nextState, quest);
        return nextState;
    }

    // For Missing Person quests, safe arrival at origin completes and pays automatically.
    if (
        quest.status === 'in_progress' &&
        family === 'rescue_person' &&
        quest.objectiveResolution &&
        nextState.currentLocationId === quest.originLocationId
    ) {
        const completion = resolveQuestAction({
            state: nextState,
            questId: quest.id,
            action: 'complete',
            objectiveCompleted: true,
            completionEvidence: `${quest.facts.person} reached the origin settlement safely.`
        });

        outcome.questCompletions ||= [];
        outcome.questCompletions.push({
            questId: quest.id,
            title: quest.title,
            rewards: completion.rewards,
            levelUps: completion.levelUps || []
        });
        return completion.state;
    }

    const gate = quest.currentGate;
    if (
        quest?.status !== 'in_progress' ||
        nextState.currentLocationId !== (gate?.destinationId || quest.destinationId) ||
        ['active', 'spotted'].includes(nextState.encounter?.status)
    ) {
        return nextState;
    }

    // Quest instances house their linked showdown inside their inner chamber,
    // so arriving at the regional node leaves entering the site to the player.
    if (quest.instanceId) {
        return nextState;
    }

    // Fallback for road-based combat contracts without a Quest Instance.
    if (['defeat_elite', 'rescue_person'].includes(family) && gate.trigger === 'linked_combat') {
        const spawned = spawnLinkedQuestEncounter(nextState, quest.id);
        nextState = spawned.state;
        const questEncounter = {
            questId: quest.id,
            id: spawned.encounter.id,
            targetId: quest.targetId,
            status: 'spotted',
            foe: spawned.encounter.foes[0]
        };
        outcome.questEncounters.push(questEncounter);
        outcome.questEncounter ||= questEncounter;
        return nextState;
    }

    if (gate.trigger !== 'arrival' && gate.trigger !== 'arrival_with_evidence') {
        return nextState;
    }

    const place = nextState.places?.[quest.destinationId];
    assert(place, 'Arrival gate needs an established destination');

    const withEvidence = gate.trigger === 'arrival_with_evidence';
    const evidence = withEvidence ? quest.facts?.evidence : `Arrived at ${place.label}.`;
    assert(typeof evidence === 'string' && evidence.length > 0, 'Arrival gate needs established evidence');

    if (gate.step < quest.gates) {
        const progression = resolveQuestAction({
            state: nextState,
            questId: quest.id,
            action: 'clear_gate',
            objectiveCompleted: true,
            completionEvidence: withEvidence ? `Found ${evidence} at ${place.label}.` : evidence
        });

        nextState = progression.state;
        const questGate = {
            questId: quest.id,
            completed: progression.completedGate,
            next: progression.nextGate,
            evidence: withEvidence ? evidence : null,
            linkedEncounter: progression.linkedEncounter || null
        };
        outcome.questGates.push(questGate);
        outcome.questGate ||= questGate;
        return nextState;
    }

    const progression = resolveQuestAction({
        state: nextState,
        questId: quest.id,
        action: 'resolve_objective',
        objectiveCompleted: true,
        objectiveRoute: 'other',
        completionEvidence: evidence
    });

    nextState = progression.state;
    quest = findQuestById(nextState, questId);
    assert(quest, `Arrival lost its quest record: ${questId}`);

    quest.completedGates ||= [];
    if (!quest.completedGates.some(completed => completed.step === gate.step)) {
        quest.completedGates.push({ ...gate, completionEvidence: evidence });
    }

    // resolve_objective owns System payment or the Missing Person safety-return lead.
    const questObjectiveSecured = {
        questId: quest.id,
        evidence,
        questCompletion: progression.questCompletion || null
    };
    outcome.questObjectiveSecuredList.push(questObjectiveSecured);
    outcome.questObjectiveSecured ||= questObjectiveSecured;
    return nextState;
}

/*
 * Shared cache/chest loot generator used by overland hidden caches and
 * future instance chests. Applies the rolled reward immediately to saved
 * state so no GM-to-extension tag is required.
 */
function rollChestLoot(state, zone, sourceId, source = 'hidden_cache') {
    const table = source === 'instance_chest'
        ? 'instance_chest'
        : 'hidden_cache';

    const privileges = achievementPrivileges(state.crew);

    const matrixBonusPoints = table === 'instance_chest'
        ? privileges.chestMatrixPoints
        : privileges.cacheMatrixPoints;

    const receipt = rollTreasureFromState(
        state,
        table,
        {
            zone,
            sourceId,
            matrixBonusPoints
        }
    );

    /*
     * Transitional presentation compatibility: keep the historical
     * `kind` vocabulary where the meaning is unchanged. New categories
     * (matrices, merchandise) use explicit kinds for the Pass 3C
     * narration update.
     */
    const outcome = { ...receipt };

    switch (receipt.category) {
        case 'curio_common':
            outcome.kind = 'curio';
            break;

        case 'curio_rare':
            outcome.kind = 'rare_curio';
            break;

        case 'silver':
            outcome.kind = 'silver';
            break;

        case 'consumable':
            outcome.kind = 'consumable';
            outcome.item = clone(receipt.consumable);
            break;

        case 'matrix_uncommon':
        case 'matrix_rare':
        case 'matrix_epic':
            outcome.kind = 'matrix';
            break;

        case 'off_class':
        case 'skill_tome':
            outcome.kind = 'merchandise';
            break;

        default:
            outcome.kind = receipt.category;
    }

    return outcome;
}

function resolveCurioAction(test) {
    assert(
        test.state && typeof test.state === 'object',
        'Curio action requires saved state'
    );
    assert(
        ['sell', 'remove', 'rename'].includes(test.action),
        `Unsupported curio action: ${test.action}`
    );
    assert(
        typeof test.curioId === 'string' && test.curioId.length > 0,
        'Curio action requires curioId'
    );

    const state = clone(test.state);
    state.inventory ||= {};
    state.inventory.curios ||= [];

    const index = state.inventory.curios.findIndex(
        entry => entry?.id === test.curioId
    );

    assert(index >= 0, `Curio not found: ${test.curioId}`);

    if (test.action === 'rename') {
        const curio = state.inventory.curios[index];
        const cleaned = String(test.name ?? '')
            .replace(/[\r\n]+/g, ' ')
            .replace(/[<>]/g, '')
            .replace(/\s{2,}/g, ' ')
            .trim()
            .slice(0, 60);

        assert(
            cleaned.length >= 3,
            'Curio name must be at least 3 characters'
        );

        const sameSlotSwipe =
            Number.isInteger(test.replySlot) &&
            curio.nameEstablishedAtSlot === test.replySlot;

        if ((curio.nameEstablished === true && !sameSlotSwipe) || curio.name === cleaned) {
            return {
                ok: true,
                created: false,
                action: 'rename',
                curio,
                silverGained: 0,
                state
            };
        }

        curio.name = cleaned;
        curio.nameEstablished = true;
        if (Number.isInteger(test.replySlot)) {
            curio.nameEstablishedAtSlot = test.replySlot;
        }

        return {
            ok: true,
            created: true,
            action: 'rename',
            curio,
            silverGained: 0,
            state
        };
    }

    const [curio] = state.inventory.curios.splice(index, 1);
    let silverGained = 0;

    if (test.action === 'sell') {
        /*
         * Curio sale privileges improve the complete sale value once,
         * before rounding. The curio's saved value remains its base.
         */
        const baseValue = int(curio.value, 'curio.value', 1);
        const bonusPct =
            achievementPrivileges(state.crew).curioResalePct;

        silverGained = amountWithPercentageBonus(
            baseValue,
            bonusPct
        );
        state.crew.purse =
            int(state.crew.purse, 'crew purse') + silverGained;
    }

    return {
        ok: true,
        action: test.action,
        curio,
        silverGained,
        state
    };
}

function createRumorLeadTarget(state, template, idSuffix) {
    const regionMap = state.world?.zones?.[state.zone]?.regionMap || null;
    const node = pickRumorTargetNode(state, state.zone);

    if (node && regionMap) {
        const label = regionNodeDisplayLabel(state, regionMap, node.id);
        state.places[node.id] ||= {
            id: node.id,
            label,
            zone: state.zone,
            kind: 'region_wild',
            visited: Boolean(node.explored)
        };
        return { placeId: node.id, placeLabel: label };
    }

    const placeId = `place-z${state.zone}-${template.id}-${idSuffix}`;
    state.places[placeId] ||= {
        id: placeId,
        label: template.place,
        zone: state.zone,
        knownFrom: 'rumor',
        visited: false
    };
    return { placeId, placeLabel: template.place };
}

function resolveTravelStep(test) {
    assert(test.state && typeof test.state === 'object', 'Travel step requires saved state');
    assert(typeof test.stepId === 'string' && test.stepId.length > 0, 'Travel step requires a stable stepId');

    let state = clone(test.state);
    assert(!state.activeInstanceId, 'Leave the instance before using overland movement');

    state.travelSteps ||= {};
    state.inquiries ||= {};
    state.socialSeeds ||= {};
    state.places ||= {};
    state.leads ||= {};

    // Replay saved result for this stepId before altering journeys or rolling.
    const existing = state.travelSteps[test.stepId];
    if (existing) {
        return { ok: true, created: false, ...clone(existing), state };
    }

    const regionMap = state.world?.zones?.[state.zone]?.regionMap || null;
    const regionOriginId = state.currentPosition?.nodeId || state.currentLocationId;

    /*
     * A border crossing is one confirmed movement, never a journey to
     * the next settlement. The physical departure tile owns the road.
     * Its destination is applied atomically with the crossing so a
     * cancelled queued move cannot change the selected region.
     */
    if (test.destinationId?.startsWith('cross:')) {
        assert(!state.currentJourney && !hasLiveEncounter(state),
            'Finish travel or combat before crossing');

        const departure = regionMap?.nodes?.[regionOriginId];
        const fromZone = state.zone;
        const toZone = fromZone + 1;
        const previous = savedZoneRecord(state, fromZone);
        const optionId = test.destinationId.slice(6);
        const option = previous.onwardOptions?.find(o => o.id === optionId);

        assert(
            departure?.kind === 'border' &&
            departure.entryOnly !== true &&
            departure.explored === true &&
            departure.onwardOptionId === optionId &&
            state.currentLocationId === departure.id && option,
            'Reach the selected border before crossing'
        );
        assert(state.world.zones[toZone]?.visited !== true,
            'The next region has already been visited');

        // Forward-only departure retires leftover regional business.
        // The confirmation window explicitly warns about this.
        state = retireUnfinishedZoneBusiness(
            state,
            fromZone,
            'Departed the region permanently.'
        );
        const oldZone = savedZoneRecord(state, fromZone);

        applyOnwardOptionToNextZone(
            state,
            fromZone,
            option
        );

        /*
         * The confirmed physical crossing owns progression.
         * Selecting a road, swerving it or assigning its names
         * never locks the crew's entry level or difficulty.
         */
        const next = establishRegionalArrival(
            state,
            fromZone,
            toZone
        );

        normalizeChroniclesState(state);
        if (!state.chronicles.pendingDepartureZones.includes(fromZone)) {
            state.chronicles.pendingDepartureZones.push(fromZone);
        }

        next.arrivalFrom = {
            zone: fromZone,
            direction: option.direction,
            roadId: option.id
        };

        const flavor = next.flavor;

        state.zone = toZone;
        state.currentJourney = null;
        delete state.curioBriefedForVisit;
        if (state.gmQuestProposals) state.gmQuestProposals.pending = null;

        ensureWorldRecords(state);
        const entrance = installRegionalEntrance(state, toZone, option.direction);
        state.currentLocationId = entrance.id;
        state.currentPosition = { nodeId: entrance.id };

        const outcome = {
            stepId: test.stepId,
            zone: toZone,
            regionMove: true,
            event: 'border_crossing',
            destinationId: entrance.id,
            destinationLabel: entrance.label,
            destinationTerrain: REGION_TERRAINS[entrance.terrainId]?.label || null,
            travelRoll: null,
            movement: {
                travelStepConsumed: true,
                journeySegmentConsumed: false,
                arrivalOnly: false,
                interrupted: false
            },
            zoneTransition: {
                fromZone, toZone,
                fromRegion: zoneDisplayName(state, fromZone),
                toRegion: zoneDisplayName(state, toZone),
                fromGeography: oldZone.geography?.description,
                toGeography: next.geography?.description,
                departureDirection: option.direction,
                arrivalDirection: next.regionMap.entryDirection,
                settlementLabel: savedPrimarySettlement(state, toZone).label,
                flavor: clone(flavor),
                populace: clone(zoneSpineBlueprint(state.world, toZone).populace)
            }
        };

        state.travelSteps[test.stepId] = clone(outcome);
        return { ok: true, created: true, ...outcome, state };
    }

    // Existing saved journeys may finish, but new interregional
    // movement must originate at a physical onward border.
    if (test.destinationId &&
        test.destinationId !== state.currentJourney?.destinationId) {
        const destinationZone = state.places?.[test.destinationId]?.zone ??
            Object.values(state.world.settlements).find(
                s => s.locationId === test.destinationId
            )?.zone;
        assert(destinationZone == null || destinationZone === state.zone,
            'Use an onward border to leave this region');
    }

    // Regional overland movement uses explored intermediate tiles only.

    if (
        !state.currentJourney &&
        test.destinationId &&
        regionMap?.nodes?.[test.destinationId] &&
        regionMap.nodes[regionOriginId]
    ) {

        assert(
            !['active', 'spotted'].includes(state.encounter?.status),
            'Resolve or avoid the current encounter before moving'
        );

        const path = findRegionPath(regionMap, regionOriginId, test.destinationId);
        assert(path, 'Explore an adjacent stretch first to reach that area');

        const targetNode = regionMap.nodes[test.destinationId];
        const originNode = regionMap.nodes[regionOriginId];

        const alreadyExplored = Boolean(targetNode.explored);

        const passedThrough = path
            .slice(1, -1)
            .map(id => regionNodeDisplayLabel(state, regionMap, id));

        const destinationLabel = regionNodeDisplayLabel(
            state,
            regionMap,
            targetNode.id
        );

        /*
         * Terrain belongs to the saved map. Keep a compact snapshot
         * on the movement receipt so swipes retain the same geography
         * independently of later site naming or subsequent movement.
         */
        const terrainForNode = node => {
            if (!node) return null;
            if (node.kind === 'settlement') return 'the settlement';
            if (node.kind === 'border') return 'the regional border road';
            return REGION_TERRAINS[node.terrainId]?.label || null;
        };

        const originTerrain = terrainForNode(originNode);
        const destinationTerrain = terrainForNode(targetNode);

        const terrainRoute = [];

        if (regionMap.layoutRevision >= 3) {
            for (const id of path) {
                const label = terrainForNode(regionMap.nodes[id]);

                if (
                    label &&
                    terrainRoute.at(-1) !== label
                ) {
                    terrainRoute.push(label);
                }
            }
        }

        state.currentJourney = null;
        delete state.curioBriefedForVisit;

        const chartedLandfall = regionMap.enRoute === true
            ? completeEnRouteLandfall(state, savedZoneRecord(state, state.zone))
            : null;

        targetNode.explored = true;
        state.places[targetNode.id] ||= {
            id: targetNode.id,
            label: destinationLabel,
            zone: state.zone,
            kind: targetNode.kind === 'settlement'
                ? 'settlement'
                : targetNode.kind === 'border'
                    ? 'region_border'
                    : 'region_wild',
            visited: true
        };
        state.places[targetNode.id].visited = true;
        state.currentLocationId = targetNode.id;
        state.currentPosition = { nodeId: targetNode.id };

        if (targetNode.kind === 'settlement') {
            regionMap.settlementReached = true;
        }

        const borderRoad = targetNode.kind === 'border' && targetNode.onwardOptionId
            ? clone(
                (state.world?.zones?.[state.zone]?.onwardOptions || []).find(
                    opt => opt.id === targetNode.onwardOptionId
                ) || null
            )
            : null;

        const hasOpenRumor = Object.values(state.leads || {}).some(lead =>
            lead?.kind === 'rumor' &&
            lead.status === 'known' &&
            lead.targetType === 'place' &&
            lead.targetId === targetNode.id
        );
        const arrivalQuests = questsForArrival(state, targetNode.id);
        const dungeonRecord = state.world?.zones?.[state.zone]?.dungeon;
        const dungeonPending =
            dungeonRecord?.established === true &&
            dungeonRecord.discovered !== true &&
            dungeonRecord.entranceNodeId === targetNode.id;
        const returningToOutdoorElite =
            targetNode.outdoorElite?.status === 'unresolved';

        const hasAuthoredAnchor =
            targetNode.kind === 'settlement' ||
            Boolean(targetNode.instanceId) ||
            hasOpenRumor ||
            arrivalQuests.length > 0 ||
            dungeonPending ||
            returningToOutdoorElite;

        const outcome = {

            stepId: test.stepId,
            zone: state.zone,
            regionMove: true,
            destinationId: targetNode.id,
            destinationLabel,
            ...(passedThrough.length > 0 ? { passedThrough } : {}),
            ...(chartedLandfall ? { chartedLandfall } : {}),
            ...(borderRoad ? { borderRoad } : {}),
            ...(regionMap.layoutRevision >= 3
                ? {
                    originTerrain,
                    destinationTerrain,
                    terrainRoute
                }
                : {}),
            travelRoll: null,
            event: alreadyExplored ? 'region_retrace' : 'region_arrival',
            movement: {
                travelStepConsumed: true,
                journeySegmentConsumed: false,
                arrivalOnly: alreadyExplored || hasAuthoredAnchor,
                interrupted: false
            },
            encounterId: null,
            encounter: null,
            environmentalSign: null,
            cache: null,
            hiddenInstance: null,
            discovery: null,
            social: null,
            rumor: null
        };

        if (returningToOutdoorElite) {
            const encounter = restoreOrCreateOutdoorElite(
                state,
                targetNode
            );

            outcome.event = 'outdoor_elite';
            outcome.outdoorEliteRevisit = true;
            outcome.encounterId = encounter.id;
            outcome.encounter = clone(encounter);
        }

        if (!alreadyExplored && !hasAuthoredAnchor) {
            let travelRoll = null;
            let event;

            if (targetNode.seededEvent && !targetNode.seededConsumed) {
                event = targetNode.seededEvent;
                targetNode.seededConsumed = true;
            } else {
                travelRoll = roll(state, 100);
                event =
                    travelRoll <= 22 ? 'quiet_travel' :
                    travelRoll <= 49 ? 'passing_vignette' :
                    travelRoll <= 57 ? 'hidden_cache' :
                    travelRoll <= 67 ? incidentalDiscoveryFromRoll(travelRoll - 57) :
                    travelRoll <= 76 ? 'point_of_interest' :
                    travelRoll <= 84 ? 'wild_encounter' :
                    travelRoll <= 97 ? 'social_opportunity' :
                    'hidden_instance';
            }

            outcome.travelRoll = travelRoll;
            outcome.event = event;

            if (event === 'outdoor_elite') {
                const encounter = restoreOrCreateOutdoorElite(
                    state,
                    targetNode
                );

                outcome.encounterId = encounter.id;
                outcome.encounter = clone(encounter);
                outcome.outdoorEliteRevisit = false;

            } else if (event === 'hidden_cache') {
                outcome.cache = rollChestLoot(state, state.zone, test.stepId);
                targetNode.featureNote = 'Cache Found';

            } else if (event === 'hidden_instance') {
                const created = createHiddenInstance(state, state.zone, test.stepId, {
                    anchorNodeId: targetNode.id
                });
                outcome.hiddenInstance = {
                    id: created.id,
                    entranceId: created.entranceId,
                    label: created.label,
                    atEntrance: true
                };
            } else if (event === 'dungeon_clue') {
                const clueRecord = dungeonRecord?.clueAnchors?.find(
                    entry => entry.nodeId === targetNode.id
                );
                if (clueRecord && dungeonRecord?.discovered !== true) {
                    clueRecord.delivered = true;
                    targetNode.featureNote = 'Dungeon Clue';
                    outcome.dungeonClue = {
                        register: clueRecord.register,
                        guidance: clueRecord.guidance,
                        entranceDirection: clueRecord.entranceDirection
                    };
                } else {
                    outcome.event = 'passing_vignette';
                }
            }
                else if (event === 'quest_hook') {
                const issuer = questIssuerSettlement(state);
                const inquiryId = `overland-${test.stepId}`;
                state.inquiries[`rumor:${inquiryId}`] = {
                    id: inquiryId,
                    type: 'rumor',
                    zone: state.zone,
                    roll: 10,
                    result: 'genuine_unclaimed_quest_or_dungeon_hook',
                    lootSeed: null,
                    questSeed: {
                        source: 'overland',
                        roll: 10,
                        result: 'genuine_unclaimed_quest_or_dungeon_hook'
                    },
                    questSeedConsumed: false
                };
                const offered = resolveQuestSeed({
                    state,
                    inquiryId,
                    zone: state.zone,
                    settlementId: issuer.id
                });
                state = offered.state;
                outcome.questOffer = clone(offered.quest);
                const updatedNode = state.world?.zones?.[state.zone]?.regionMap?.nodes?.[targetNode.id];
                if (updatedNode) updatedNode.featureNote = 'Quest Lead';

            } else if (event === 'point_of_interest') {
                const percent = roll(state, 4) + 1;
                const baseXp = Math.max(
                    1,
                    Math.round(nextXp(state.crew.level) * percent / 100)
                );
                const xpQuote = achievementXpQuote(
                    state.crew,
                    baseXp,
                    'landmark'
                );
                const levelUps = applyXp(state.crew, xpQuote.totalXp);
                outcome.discovery = {
                    xp: xpQuote.totalXp,
                    baseXp: xpQuote.baseXp,
                    bonusPct: xpQuote.bonusPct,
                    percent,
                    levelUps
                };
                targetNode.featureNote = 'Landmark';
            } else if (event === 'wild_encounter') {

                assert(
                    !state.encounter || ['cleared', 'fled', 'dead'].includes(state.encounter.status),
                    'Cannot discover a new encounter while another is unresolved'
                );
                const spawned = spawnEncounter({
                    state,
                    zone: state.zone,
                    encounterType: 'wild',
                    siteAffinity: test.siteAffinity || 'ordinary',
                    encounterId: `travel-${test.stepId}`
                });
                state.rngState = spawned.state.rngState;
                state.encounter = spawned.encounter;
                outcome.encounterId = state.encounter.id;
                outcome.encounter = clone(state.encounter);
            } else if (event === 'social_opportunity') {
                const socialId = `sign-traveler-${test.stepId}`;
                const social = resolveSocialSeed({ state, socialId });
                state = social.state;
                outcome.social = clone(social.seed);

                const picked =
                    social.seed.actorType !== 'immortal' && roll(state, 4) <= 3
                        ? pickZoneRumor(state, 'overland')
                        : null;
                if (picked) {
                    const { template, delivery } = picked;
                    const leadId = `rumor-${test.stepId}`;
                    const { placeId, placeLabel } = createRumorLeadTarget(state, template, test.stepId);

                    state.leads[leadId] = {
                        id: leadId,
                        kind: 'rumor',
                        templateId: template.id,
                        delivery,
                        claim: template.claim,
                        sourceId: socialId,
                        targetType: 'place',
                        targetId: placeId,
                        status: 'known'
                    };

                    ensureWorldRecords(state);
                    recordCrewKnowledge(state, {
                        id: `knowledge-testimony-${leadId}`,
                        kind: 'testimony',
                        knowledgeType: 'testimony',
                        certainty: 'unverified_claim',
                        summary: template.claim,
                        source: { id: socialId, type: 'traveler' },
                        learnedAtLocationId: state.currentLocationId,
                        learnedAtZone: state.zone
                    });
                    outcome.rumor = {
                        id: leadId,
                        claim: template.claim,
                        targetId: placeId,
                        targetLabel: placeLabel,
                        delivery
                    };
                }
            }
        }

        if (!alreadyExplored) {
            const activeMsq = state.world?.zones?.[state.zone]?.msq;
            if (activeMsq?.status === 'active' && Number(activeMsq.pendingBeatDelay || 0) > 0) {
                activeMsq.pendingBeatDelay -= 1;
            }
        }

        for (const arrivalQuest of questsForArrival(state, targetNode.id)) {
            state = completeQuestArrivalGate(state, outcome, arrivalQuest.id);
        }

        // Re-read after arrival/social/quest clones so mutations land on live state.
        const liveZoneRecord = state.world?.zones?.[state.zone];
        const liveTargetNode =
            liveZoneRecord?.regionMap?.nodes?.[targetNode.id] || null;
        const liveDungeonRecord = liveZoneRecord?.dungeon || null;

        /*
         * Zone dungeon discovery is diegetic: arriving at the entrance
         * node reveals and pins it. The GM narrates the reveal in this
         * reply; entering remains a player decision via the Instance tab.
         */
        let dungeonJustDiscovered = false;
        if (
            liveTargetNode &&
            liveDungeonRecord?.established === true &&
            liveDungeonRecord.discovered !== true &&
            liveDungeonRecord.entranceNodeId === liveTargetNode.id
        ) {
            const dungeonInstanceId = `instance-z${state.zone}-known`;
            liveDungeonRecord.discovered = true;
            liveDungeonRecord.discoveredAtStep = test.stepId;
            liveTargetNode.instanceId = dungeonInstanceId;
            liveTargetNode.featureNote = 'Zone Dungeon';
            ensureKnownInstance(state);
            dungeonJustDiscovered = true;
            const dungeonInstance = state.instances?.[dungeonInstanceId];
            outcome.dungeonDiscovery = {
                instanceId: dungeonInstanceId,
                entranceNodeId: liveTargetNode.id,
                entranceLabel: dungeonInstance?.label || 'the zone dungeon',
                wingCount: liveDungeonRecord.wings?.length || 2,
                bossUnlock: liveDungeonRecord.bossUnlock || 'wings_cleared'
            };
        }

        // Auto-enter non-exhausted Known and Quest instances on arrival;
        // Hidden instances always stay outside until the player chooses to enter.
        // Skip auto-enter when the dungeon was just discovered or an unrelated
        // overland quest/rumor is anchored on this node.
        const siteAtNode = liveTargetNode?.instanceId
            ? state.instances?.[liveTargetNode.instanceId]
            : null;

        const hasExternalOverlandAnchor =
            hasOpenRumor ||
            questsForArrival(state, targetNode.id).some(
                q => q.instanceId !== siteAtNode?.id
            );
        if (
            siteAtNode &&
            !['hidden', 'delve'].includes(siteAtNode.kind) &&
            siteAtNode.status !== 'exhausted' &&
            !state.activeInstanceId &&
            !dungeonJustDiscovered &&
            !hasExternalOverlandAnchor &&
            !['active', 'spotted'].includes(state.encounter?.status)
        ) {

            state.activeInstanceId = siteAtNode.id;
            siteAtNode.currentRoomId = 'entrance';
            const entranceRoom = siteAtNode.rooms?.entrance || null;
            if (entranceRoom) entranceRoom.visited = true;

            outcome.autoEnteredInstance = {
                id: siteAtNode.id,
                label: siteAtNode.label,
                roomId: entranceRoom?.id || 'entrance',
                roomLabel: entranceRoom?.label || 'Entrance',
                knownExits: entranceRoom
                    ? entranceRoom.exits.map(id => {
                        const target = siteAtNode.rooms[id];
                        return {
                            id,
                            visited: Boolean(target.visited),
                            label: target.visited ? target.label : 'Unexplored passage',
                            blocked: isInstanceRoomBlocked(siteAtNode, target)
                        };
                    })
                    : []
            };
        }

        state.travelSteps[test.stepId] = clone(outcome);
        return { ok: true, created: true, ...outcome, state };
    }

    // Explicit UI movement takes precedence over automatic quest-return routing.
    if (test.destinationId) {
        assert(typeof test.destinationId === 'string' && test.destinationId.length > 0, 'Explicit movement requires destinationId');
        assert(
            !['active', 'spotted'].includes(state.encounter?.status),
            'Resolve or avoid the current encounter before changing destination'
        );

        const destination =
            state.places?.[test.destinationId] ||
            Object.values(state.world?.settlements || {}).find(entry => entry.locationId === test.destinationId);
        assert(destination, `Unknown known destination: ${test.destinationId}`);

        if (state.currentJourney && state.currentJourney.destinationId !== test.destinationId) {
            state = resolveJourneyAction({ state, action: 'cancel' }).state;
        }
        if (!state.currentJourney) {
            state = resolveJourneyAction({ state, action: 'start', destinationId: test.destinationId }).state;
        }
    }

    // Auto-route home when a single rescue/retrieval quest awaits return and no destination was chosen.
    if (!state.currentJourney && !test.destinationId) {
        const returnCandidates = ensureQuestJournal(state).accepted.filter(quest =>
            quest.status === 'in_progress' &&
            Boolean(quest.objectiveResolution) &&
            ['rescue_person', 'retrieve_item'].includes(quest.structureV2?.family) &&
            Boolean(quest.turnIn?.locationId) &&
            state.currentLocationId !== quest.turnIn.locationId
        );

        if (returnCandidates.length === 1) {
            const returnQuest = returnCandidates[0];
            const safetyId = returnQuest.turnIn.locationId;
            const safetySettlement = Object.values(state.world?.settlements || {}).find(
                entry => entry.locationId === safetyId
            );
            assert(safetySettlement, 'Quest return settlement is unavailable');

            const route = shortestRoute(state, safetyId);
            assert(route && route.totalSegments > 0, `No return route to ${safetySettlement.label}`);

            state.currentJourney = {
                id: `return-${returnQuest.id}`,
                type: 'quest_return',
                questId: returnQuest.id,
                leadId: `quest-return-${returnQuest.id}`,
                destinationId: safetyId,
                destinationLabel: safetySettlement.label,
                originId: route.originId,
                route: route.path,
                legs: route.legs,
                totalSegments: route.totalSegments,
                completedSegments: 0,
                status: 'traveling'
            };
        }
    }

    assert(!['active', 'spotted'].includes(state.encounter?.status), 'Resolve or avoid the current encounter before moving');

    let journey = state.currentJourney;
    if (journey?.status === 'paused') journey.status = 'traveling';
    delete state.curioBriefedForVisit;

    // Last route segment: destination content supplies the arrival scene without a random travel roll.
    if (journey && journey.completedSegments >= journey.totalSegments - 1) {
        int(journey.totalSegments, 'journey.totalSegments', 1);
        int(journey.completedSegments, 'journey.completedSegments');
        assert(journey.completedSegments <= journey.totalSegments, 'Journey progress exceeds its route');

        const finalSegmentConsumed = journey.completedSegments < journey.totalSegments;
        if (finalSegmentConsumed) journey.completedSegments += 1;

        state.places[journey.destinationId].visited = true;
        journey.status = 'arrived';

        const arrival = {
            stepId: test.stepId,
            zone: state.zone,
            travelRoll: null,
            event: 'journey_arrival',
            destinationLabel: journey.destinationLabel,
            destinationId: journey.destinationId,
            movement: {
                travelStepConsumed: true,
                journeySegmentConsumed: finalSegmentConsumed,
                arrivalOnly: true,
                interrupted: false,
                completedSegments: journey.completedSegments,
                totalSegments: journey.totalSegments
            },
            journey: clone(journey)
        };

        state.currentJourney = null;
        state.currentLocationId = journey.destinationId;
        state.currentPosition = { nodeId: journey.destinationId };
        state = applyArrivalLocation(state, journey.destinationId, arrival);

        for (const arrivalQuest of questsForArrival(state, arrival.destinationId)) {
            state = completeQuestArrivalGate(state, arrival, arrivalQuest.id);
        }

        state.travelSteps[test.stepId] = clone(arrival);
        return { ok: true, created: true, ...arrival, state };
    }

    // Destinationless exploration from a settlement or instance entrance steps out into settlement outskirts.
    if (!journey && !test.destinationId) {
        const currentPlace = state.places?.[state.currentLocationId];
        const settlement =
            Object.values(state.world?.settlements || {}).find(
                entry => entry.locationId === state.currentLocationId && entry.zone === state.zone
            ) ||
            (currentPlace?.kind === 'instance_entrance' ? savedPrimarySettlement(state, state.zone) : null);

        if (settlement) {
            const outskirtsId = `outskirts-${settlement.id}`;
            state.places[outskirtsId] ||= {
                id: outskirtsId,
                label: `${settlement.label} Outskirts`,
                zone: settlement.zone,
                kind: 'settlement_outskirts',
                visited: false
            };

            state.routeEdges ||= [];
            const linked = state.routeEdges.some(
                edge =>
                    (edge.fromId === settlement.locationId && edge.toId === outskirtsId) ||
                    (edge.fromId === outskirtsId && edge.toId === settlement.locationId)
            );
            if (!linked) {
                state.routeEdges.push({
                    fromId: settlement.locationId,
                    toId: outskirtsId,
                    length: 1,
                    kind: 'settlement_outskirts_access',
                    fromZone: settlement.zone,
                    toZone: settlement.zone
                });
            }

            state.currentLocationId = outskirtsId;
            state.currentPosition = { nodeId: outskirtsId };
            state.places[outskirtsId].visited = true;
        }
    }

    const travelRoll = roll(state, 100);
    const event =
        travelRoll <= 22 ? 'quiet_travel' :
        travelRoll <= 49 ? 'passing_vignette' :
        travelRoll <= 57 ? 'hidden_cache' :
        travelRoll <= 67 ? incidentalDiscoveryFromRoll(travelRoll - 57) :
        travelRoll <= 76 ? 'point_of_interest' :
        travelRoll <= 84 ? 'wild_encounter' :
        travelRoll <= 97 ? 'social_opportunity' :
        'hidden_instance';

    const outcome = {
        stepId: test.stepId,
        zone: state.zone,
        travelRoll,
        event,
        movement: { travelStepConsumed: true, journeySegmentConsumed: false, arrivalOnly: false, interrupted: false },
        encounterId: null,
        encounter: null,
        environmentalSign: null,
        cache: null,
        hiddenInstance: null,
        discovery: null,
        social: null,
        rumor: null
    };

    if (event === 'hidden_cache') {
        outcome.cache = rollChestLoot(state, state.zone, test.stepId);
    } else if (event === 'hidden_instance') {
        const created = createHiddenInstance(state, state.zone, test.stepId);
        const atEntrance = !state.currentJourney;
        if (atEntrance) {
            state.currentLocationId = created.entranceId;
            state.currentPosition = { nodeId: created.entranceId };
            state.places[created.entranceId].visited = true;
        }
        outcome.hiddenInstance = { id: created.id, entranceId: created.entranceId, label: created.label, atEntrance };
    } else if (event === 'point_of_interest') {
        const percent = roll(state, 4) + 1;
        const baseXp = Math.max(
            1,
            Math.round(nextXp(state.crew.level) * percent / 100)
        );
        const xpQuote = achievementXpQuote(
            state.crew,
            baseXp,
            'landmark'
        );
        const levelUps = applyXp(state.crew, xpQuote.totalXp);
        outcome.discovery = {
            xp: xpQuote.totalXp,
            baseXp: xpQuote.baseXp,
            bonusPct: xpQuote.bonusPct,
            percent,
            levelUps
        };
    } else if (event === 'wild_encounter') {
        assert(
            !state.encounter || ['cleared', 'fled', 'dead'].includes(state.encounter.status),
            'Cannot discover a new encounter while another is unresolved'
        );
        const spawned = spawnEncounter({
            state,
            zone: state.zone,
            encounterType: 'wild',
            siteAffinity: test.siteAffinity || 'ordinary',
            encounterId: `travel-${test.stepId}`
        });
        state.rngState = spawned.state.rngState;
        state.encounter = spawned.encounter;
        outcome.encounterId = state.encounter.id;
        outcome.encounter = clone(state.encounter);
        if (journey) {
            journey.status = 'paused';
            outcome.movement.interrupted = true;
        }
    } else if (event === 'social_opportunity') {
        const socialId = `travel-traveler-${test.stepId}`;
        const social = resolveSocialSeed({ state, socialId });
        state = social.state;
        journey = state.currentJourney;
        outcome.social = clone(social.seed);

        const picked =
            social.seed.actorType !== 'immortal' && roll(state, 4) <= 3
                ? pickZoneRumor(state, 'overland')
                : null;
        if (picked) {
            const { template, delivery } = picked;
            const leadId = `rumor-${test.stepId}`;
            const { placeId, placeLabel } = createRumorLeadTarget(state, template, test.stepId);

            state.leads[leadId] = {
                id: leadId,
                kind: 'rumor',
                templateId: template.id,
                delivery,
                claim: template.claim,
                sourceId: socialId,
                targetType: 'place',
                targetId: placeId,
                status: 'known'
            };

            ensureWorldRecords(state);
            recordCrewKnowledge(state, {
                id: `knowledge-testimony-${leadId}`,
                kind: 'testimony',
                knowledgeType: 'testimony',
                certainty: 'unverified_claim',
                summary: template.claim,
                source: { id: socialId, type: 'traveler' },
                learnedAtLocationId: state.currentLocationId,
                learnedAtZone: state.zone
            });
            outcome.rumor = {
                id: leadId,
                claim: template.claim,
                targetId: placeId,
                targetLabel: placeLabel,
                delivery
            };
        }
    }

    if (journey) {
        if (journey.status !== 'paused') {
            journey.completedSegments += 1;
            state.currentPosition =
                positionAfterSegments(
                    journeyLegs(journey),
                    journey.completedSegments
                ) || state.currentPosition;
            outcome.movement.journeySegmentConsumed = true;
        }
        outcome.movement.completedSegments = journey.completedSegments;
        outcome.movement.totalSegments = journey.totalSegments;
        outcome.journey = clone(journey);
    }

    const activeMsq = state.world?.zones?.[state.zone]?.msq;
    if (activeMsq?.status === 'active' && Number(activeMsq.pendingBeatDelay || 0) > 0) {
        activeMsq.pendingBeatDelay -= 1;
    }

    state.travelSteps[test.stepId] = clone(outcome);
    return { ok: true, created: true, ...outcome, state };
}

const QUEST_OFFER_RANKS_BY_REPUTATION = {
    Unknown: ['F', 'E'],
    'Slightly Known': ['F', 'E', 'D'],
    Known: ['E', 'D', 'C'],
    'Well Respected': ['D', 'C', 'B'],
    Renowned: ['C', 'B']
};

const QUEST_REPUTATION_STEPS_PER_TIER = 3;

/*
 * Shared reputation advancement. Quest payouts and first-arrival
 * starting reputation both pass through the same tier-threshold
 * arithmetic so no caller re-implements the ladder. The saved step
 * count always stays below the per-tier threshold except at the
 * highest tier, where further steps no longer accumulate.
 */
function applyReputationSteps(record, steps, label) {
    int(steps, `${label} reputation step award`, 0);
    int(record.steps, `${label} reputation steps`);

    const tierOrder = [
        'Unknown',
        'Slightly Known',
        'Known',
        'Well Respected',
        'Renowned'
    ];

    let rung = tierOrder.indexOf(record.tier);
    assert(rung >= 0, `Unknown reputation tier: ${record.tier}`);

    assert(
        record.steps < QUEST_REPUTATION_STEPS_PER_TIER ||
            rung === tierOrder.length - 1,
        `${label} reputation steps must be below ` +
            `${QUEST_REPUTATION_STEPS_PER_TIER}`
    );

    let remaining = record.steps + steps;

    while (
        remaining >= QUEST_REPUTATION_STEPS_PER_TIER &&
        rung < tierOrder.length - 1
    ) {
        remaining -= QUEST_REPUTATION_STEPS_PER_TIER;
        rung += 1;
    }

    record.tier = tierOrder[rung];
    record.steps = rung === tierOrder.length - 1
        ? 0
        : remaining;

    return record;
}

function normalizeQuestRepTier(value) {
    assert(
        typeof value === 'string',
        'repTier must be a string'
    );

    const tier = value
        .replace(/\s*\([^)]*\)\s*$/, '')
        .trim()
        .toLowerCase();

    const label = Object.keys(QUEST_OFFER_RANKS_BY_REPUTATION)
        .find(entry => entry.toLowerCase() === tier);

    assert(label, `Unsupported reputation tier: ${value}`);

    return {
        label,
        ranks: QUEST_OFFER_RANKS_BY_REPUTATION[label]
    };
}

/*
 * Quest salvage is a crafting material, not manufactured equipment.
 * The Sealed Cache archetype pays one Uncommon Matrix whose power
 * snapshots to the issuing region's equipment reference at offer time.
 * Saved quest rewards are locked objects and are never rerolled.
 */
function makeQuestSalvage(state, zone) {
    return {
        kind: 'matrix',
        matrix: createAetherMatrix(state, 'uncommon', zone)
    };
}

/*
 * QUEST BOUNDARY INVARIANTS
 * - Engine owns rank, complete V2 gate structure, linked encounters, RNG,
 *   target IDs, and payouts. Never slice off a decisive objective.
 * - Narrator dresses scenes using zone flavor/spine and reports authored
 *   discoveries/deliveries via validated protocol tags inside <plan>.
 */

function eligibleQuestScenarios(_state, archetype, _zone, _rank, channel = 'overland') {
    const allowedForChannel =
        QUEST_ARCHETYPES_BY_CHANNEL[channel] ||
        QUEST_ARCHETYPES_BY_CHANNEL.overland;

    if (!allowedForChannel.has(archetype.id)) return [];
    return [...(archetype.scenarios || [])];
}

/*
/*
 * Optional overland contracts should offer either an actual person
 * worth interacting with or a mechanically resolved Site adventure.
 * Generic hands-on errands and sealed treasure obstacles remain valid
 * MSQ ingredients but no longer consume random sidequest opportunities.
 *
 * The MSQ selects its authored archetype independently through
 * eligibleQuestScenarios(); do not remove the underlying catalog rows.
 * GM proposals may still explicitly request a field_job or local_bounty.
 */
const OVERLAND_CHANNEL_ARCHETYPES = new Set([
    'missing_person',
    'courier_recovery',
    'local_bounty'
]);

/*
 * A sidequest earns its place through an interesting interaction,
 * competing interests, investigation or meaningful tactical content.
 * The MSQ retains its broader environmental and technical vocabulary.
 *
 * Weight selection consumes one RNG roll. Do not repeat the most
 * recently used lens when another compatible option exists.
 */
function pickQuestProblemLens(state, { sidequest = false } = {}) {
    const lastId = state.lastQuestProblemLensId || null;

    const sidequestWeights = {
        social_leverage: 4,
        dirty_twist: 4,
        field_deduction: 2,
        stealth_timing: 1
    };

    const compatible = QUEST_PROBLEM_LENSES.filter(entry =>
        !sidequest || Number(sidequestWeights[entry.id] || 0) > 0
    );

    assert(compatible.length > 0, 'No compatible quest problem lenses');

    const fresh = compatible.filter(entry => entry.id !== lastId);
    const pool = fresh.length > 0 ? fresh : compatible;

    const weighted = pool.flatMap(entry =>
        Array(sidequest ? sidequestWeights[entry.id] : 1).fill(entry)
    );

    const chosen = weighted[roll(state, weighted.length) - 1];
    state.lastQuestProblemLensId = chosen.id;
    return clone(chosen);
}

function eligibleQuestArchetypes(state, zone, channel = 'overland') {
    return QUEST_ARCHETYPES
        .map(archetype => ({
            archetype,
            scenarios: eligibleQuestScenarios(
                state,
                archetype,
                zone,
                null,
                channel
            )
        }))
        .filter(entry => entry.scenarios.length > 0)
        .filter(entry =>
            channel !== 'overland' ||
            OVERLAND_CHANNEL_ARCHETYPES.has(entry.archetype.id)
        );
}

function buildQuestFacts(
    state,
    archetype,
    zone,
    eligibleScenarios
) {
    assert(
        eligibleScenarios.length > 0,
        `Quest archetype ${archetype.id} has no scenario compatible with Zone ${zone}`
    );

    let variantRoll = null;
    let variantId =
        archetype.variantId ||
        eligibleScenarios[0].variantId ||
        null;

    let scenarios = eligibleScenarios;

    if ([
        'missing_person',
        'sealed_cache',
        'dormant_hazard'
    ].includes(archetype.id)) {
        const variants = [
            ...new Set(
                eligibleScenarios.map(scenario => scenario.variantId)
            )
        ];

        assert(
            variants.every(id => typeof id === 'string' && id.length > 0),
            `${archetype.label} scenarios need authored variantId values`
        );

        variantRoll = roll(state, variants.length);
        variantId = variants[variantRoll - 1];

        scenarios = eligibleScenarios.filter(
            scenario => scenario.variantId === variantId
        );
    }

    const scenarioRoll = roll(state, scenarios.length);
    const scenario = scenarios[scenarioRoll - 1];

    assert(
        scenario &&
        typeof scenario.pitch === 'string' &&
        scenario.facts &&
        typeof scenario.facts === 'object',
        `Quest archetype ${archetype.id} has an invalid scenario`
    );

    const facts = clone(scenario.facts);
    const stakesByArchetype = {
        sealed_cache: 'a sealed Pre-Calamity stash tucked away off the main routes',
        dormant_hazard: 'an active Pre-Calamity hazard or breached vault threatening nearby ground',
        missing_person: variantId === 'abducted'
            ? 'an abducted local held inside a hostile stronghold'
            : 'a missing local stranded or pinned down somewhere in the region',
        local_bounty: 'an organized hostile threat entrenched at a nearby site',
        field_job: 'a delicate hands-on problem—investigation, sabotage, mediation, or leverage—with real local stakes',
        courier_recovery: 'valuable goods, proof, or records stranded out in the region that must be recovered'
    };

    if (stakesByArchetype[archetype.id]) {
        facts.stakes = stakesByArchetype[archetype.id];
    }

    return {
        variantRoll,
        variantId: scenario.variantId || variantId,
        scenarioRoll,
        pitch: scenario.pitch,
        truth: scenario.truth,
        facts
    };
}

function scaledContractXp(crewLevel, fraction) {
    const raw = nextXp(crewLevel) * fraction;
    return Math.max(25, Math.round(raw / 5) * 5);
}

const QUEST_V2_STRUCTURES = {
    retrieve_item: {
        1: ['recover'],
        2: ['approach', 'recover'],
        3: ['approach', 'locate', 'recover'],
        4: ['approach', 'locate', 'reach_inner_site', 'recover'],
        5: ['approach', 'locate', 'reach_inner_site', 'find_access', 'recover']
    },
    rescue_person: {
        lost: {
            1: ['find_person'],
            2: ['approach', 'find_person'],
            3: ['approach', 'track', 'find_person']
        },
        abducted: {
            1: ['defeat'],
            2: ['approach', 'defeat'],
            3: ['approach', 'track', 'defeat'],
            4: ['approach', 'track', 'reach_lair', 'defeat'],
            5: ['approach', 'track', 'reach_lair', 'find_person', 'defeat']
        }
    },
    defeat_elite: {
        1: ['defeat'],
        2: ['approach', 'defeat'],
        3: ['approach', 'track', 'defeat'],
        4: ['approach', 'track', 'reach_lair', 'defeat'],
        5: ['approach', 'track', 'reach_lair', 'find_target', 'defeat']
    }
};

const QUEST_V2_STAGES = {
    retrieve_item: {
        approach:         { mode: 'traversal_discovery', trigger: 'arrival' },
        locate:           { mode: 'brain_social_heist',  trigger: 'discovery' },
        reach_inner_site: { mode: 'traversal_discovery', trigger: 'discovery' },
        find_access:      { mode: 'brain_social_heist',  trigger: 'discovery' },
        recover:          { mode: 'brain_social_heist',  trigger: 'discovery', decisive: true }
    },
    rescue_person: {
        approach:         { mode: 'traversal_discovery',   trigger: 'arrival' },
        track:            { mode: 'brain_social_heist',    trigger: 'discovery' },
        reach_lair:       { mode: 'traversal_discovery',   trigger: 'discovery' },
        find_person:      { mode: 'brain_social_heist',    trigger: 'discovery' },
        defeat:           { mode: 'combat_twist_showdown', trigger: 'linked_combat', decisive: true }
    },
    defeat_elite: {
        approach:         { mode: 'traversal_discovery',   trigger: 'arrival' },
        track:            { mode: 'brain_social_heist',    trigger: 'discovery' },
        reach_lair:       { mode: 'traversal_discovery',   trigger: 'discovery' },
        find_target:      { mode: 'brain_social_heist',    trigger: 'discovery' },
        defeat:           { mode: 'combat_twist_showdown', trigger: 'linked_combat', decisive: true }
    }
};

function validateQuestV2Structure(plan) {
    assert(plan?.version === 2, 'Expected a V2 quest structure');
    assert(
        QUEST_V2_STRUCTURES[plan.family],
        `Unsupported quest family: ${plan.family}`
    );
    int(plan.gateCount, 'quest structure gate count', 1);

    assert(
        Array.isArray(plan.gates) &&
        plan.gates.length === plan.gateCount,
        'Quest structure gate count does not match its stages'
    );

    const decisiveGates = plan.gates.filter(gate => gate.decisive);

    assert(
        decisiveGates.length === 1 &&
        plan.gates.at(-1).decisive === true,
        'Quest must end with exactly one decisive objective'
    );

    const expectedSequence =
        plan.family === 'rescue_person'
            ? QUEST_V2_STRUCTURES.rescue_person[
                plan.variantId
              ]?.[plan.gateCount]
            : QUEST_V2_STRUCTURES[plan.family][plan.gateCount];

    assert(expectedSequence, 'Unsupported quest structure length');

    for (let index = 0; index < plan.gates.length; index++) {
        const gate = plan.gates[index];

        assert(
            gate.stage === expectedSequence[index] &&
            gate.step === index + 1 &&
            gate.total === plan.gateCount,
            'Quest stages do not match the selected complete structure'
        );

        assert(
            ['arrival', 'discovery', 'linked_combat']
                .includes(gate.trigger),
            `Unsupported quest stage trigger: ${gate.trigger}`
        );
    }

    return plan;
}

function buildQuestV2Structure(family, gateCount, facts) {
    int(gateCount, 'quest structure gate count', 1);
    assert(
        facts && typeof facts === 'object',
        'Quest structure requires authored facts'
    );
    const variantId =
        family === 'rescue_person'
            ? facts.rescueVariant
            : null;

    const sequence =
        family === 'rescue_person'
            ? QUEST_V2_STRUCTURES.rescue_person[
                variantId
              ]?.[gateCount]
            : QUEST_V2_STRUCTURES[family]?.[gateCount];

    assert(
        sequence,
        `No complete ${family} structure for ${gateCount} gates` +
            (variantId ? ` (${variantId})` : '')
    );

    function fact(key) {
        const value = facts[key];
        assert(
            typeof value === 'string' && value.trim().length > 0,
            `Quest family ${family} requires fact '${key}'`
        );
        return value;
    }

    const objectiveFor = {
        retrieve_item: {
            approach:
                () => `Reach ${fact('destination')} safely.`,
            locate:
                () => `Find where ${fact('item')} is held.`,
            reach_inner_site:
                () => `Follow the lead to ${fact('item')}.`,
            find_access:
                () => `Find a way to access ${fact('item')}.`,
            recover:
                () => `Recover ${fact('item')} from ${fact('destination')}.`
        },
        rescue_person: {
            approach:
                () => `Reach ${fact('place')} safely.`,
            track:
                () => `Track ${fact('person')}'s route.`,
            reach_lair:
                () => `Find where ${fact('person')} is held.`,
            find_person:
                () => `Find ${fact('person')} and assess their situation.`,
            defeat:
                () => `Defeat the threat holding ${fact('person')}.`
        },
        defeat_elite: {
            approach:
                () => `Reach ${fact('territory')} safely.`,
            track:
                () => `Track ${fact('target')}'s route.`,
            reach_lair:
                () => `Reach ${fact('target')}'s lair at ${fact('lair')}.`,
            find_target:
                () => `Locate ${fact('target')}.`,
            defeat:
                () => `Defeat ${fact('target')}.`
        }
    }[family];

    assert(
        objectiveFor,
        `Unsupported V2 quest family: ${family}`
    );

    const gates = sequence.map((stage, index) => {
        const definition = QUEST_V2_STAGES[family]?.[stage];
        const objectiveBuilder = objectiveFor[stage];

        assert(
            definition && objectiveBuilder,
            `Missing authored definition for ${family}.${stage}`
        );

        return {
            step: index + 1,
            total: gateCount,
            stage,
            mode: definition.mode,
            trigger: definition.trigger,
            objective: objectiveBuilder(),
            decisive:
                definition.decisive === true ||
                (
                    family === 'rescue_person' &&
                    variantId === 'lost' &&
                    stage === 'find_person'
                )
        };
    });

    return validateQuestV2Structure({
        version: 2,
        family,
        variantId,
        gateCount,
        gates
    });
}

function buildQuestV2PlanForOffer(state, archetype, gateCount, facts, variantId = null) {
    const familyByArchetype = {
        sealed_cache: 'retrieve_item',
        field_job: 'retrieve_item',
        courier_recovery: 'retrieve_item',
        missing_person: 'rescue_person',
        dormant_hazard: 'defeat_elite',
        local_bounty: 'defeat_elite'
    };

    const family = familyByArchetype[archetype.id];
    if (!family) return null;

    let v2Facts;
    if (archetype.id === 'sealed_cache') {
        v2Facts = { item: facts.cache, destination: facts.place };
    } else if (archetype.id === 'field_job') {
        v2Facts = { item: facts.task, destination: facts.place };
    } else if (archetype.id === 'courier_recovery') {
        v2Facts = { item: facts.item, destination: facts.place };
    } else if (archetype.id === 'missing_person') {
        v2Facts = { person: facts.person, place: facts.place, evidence: facts.evidence, variantId };
    } else {
        v2Facts = { target: facts.threat, territory: facts.site, lair: facts.site };
    }

    const structureFacts =
        family === 'rescue_person'
            ? {
                ...v2Facts,
                rescueVariant: variantId
            }
            : v2Facts;

    if (family === 'rescue_person') {
        const validGateCounts =
            variantId === 'lost' ? [1, 2, 3] :
            variantId === 'abducted' ? [1, 2, 3, 4, 5] :
            [];

        assert(
            validGateCounts.includes(gateCount),
            `Missing Person variant ${variantId} does not support ${gateCount} gates`
        );
    }

    const structure = buildQuestV2Structure(
        family,
        gateCount,
        structureFacts
    );

    return {
        ...structure,
        facts: clone(v2Facts)
    };
}

function pickQuestTargetNode(state, zone, { needsInstanceSlot = false } = {}) {
    const regionMap = state.world?.zones?.[zone]?.regionMap;
    if (!regionMap?.nodes) return null;

    const reservedDungeonId = reservedRegionalObjectiveId(
        state,
        zone
    );

    const activeQuestDestinations = new Set(
        [
            ...(state.quests?.offered || []),
            ...(state.quests?.accepted || [])
        ]
            .filter(q => ['offered', 'in_progress'].includes(q?.status) && q.destinationId)
            .map(q => q.destinationId)
    );

    // A quest cannot silently overwrite a promised rumor destination.
    const reservedRumorIds = new Set(
        Object.values(state.leads || {})
            .filter(lead =>
                lead?.kind === 'rumor' &&
                lead.status === 'known' &&
                lead.targetType === 'place'
            )
            .map(lead => lead.targetId)
    );

    for (const contact of Object.values(
        state.socialOpportunities?.contacts || {}
    )) {
        if (contact?.pendingRumor?.placeId) {
            reservedRumorIds.add(contact.pendingRumor.placeId);
        }
    }

    const allWildNodes = Object.values(regionMap.nodes).filter(
        node =>
            node.kind === 'wild' &&
            node.id !== reservedDungeonId &&
            !reservedRumorIds.has(node.id)
    );
    const awayWildNodes = allWildNodes.filter(
        node => node.id !== state.currentLocationId
    );

    const wildNodes = awayWildNodes.length > 0 ? awayWildNodes : allWildNodes;
    const withoutInstance = wildNodes.filter(node => !node.instanceId);
    const basePool = needsInstanceSlot
        ? withoutInstance
        : (withoutInstance.length > 0 ? withoutInstance : wildNodes);

    if (basePool.length === 0) return null;

    /*
     * Quest placement should enrich the regional map, not erase its
     * discoveries. Prefer quiet unexplored terrain, then previously
     * explored ground before displacing another seeded event.
     *
     * Hidden delves, caches, contracts and dungeon clues remain
     * protected even under content pressure. The existing abstract
     * destination fallback remains available for legacy/crowded maps.
     */
    const protectedSeeds = new Set([
        'hidden_instance',
        'hidden_cache',
        'quest_hook',
        'dungeon_clue',
        'outdoor_elite'
    ]);

    const isProtected = node =>
        !node.seededConsumed &&
        protectedSeeds.has(node.seededEvent);

    const isQuietSeed = node =>
        ['quiet_travel', 'passing_vignette', null, undefined]
            .includes(node.seededEvent);
    
    const available = basePool.filter(node =>
        !activeQuestDestinations.has(node.id) &&
        !isProtected(node) &&
        !node.instanceId &&
        node.outdoorElite?.status !== 'unresolved'
    );

    const quiet = available.filter(node =>
        !node.explored && isQuietSeed(node)
    );
    const revisits = available.filter(node => node.explored);
    const ordinary = available.filter(node =>
        !node.explored &&
        node.seededEvent === 'wild_encounter'
    );

    const pool = quiet.length > 0
        ? quiet
        : revisits.length > 0
            ? revisits
            : ordinary.length > 0
                ? ordinary
                : available;

    if (pool.length === 0) return null;
    return pool[roll(state, pool.length) - 1];
}

function registerQuestDestination(state, quest) {
    state.places ||= {};
    state.leads ||= {};
    state.routeEdges ||= [];

    const zone = quest.seed?.zone ?? state.zone;
    const originSettlement = quest.originSettlementId
        ? Object.values(state.world?.settlements || {})
            .find(entry => entry.id === quest.originSettlementId)
        : savedPrimarySettlement(state, zone);

    assert(originSettlement, 'Quest origin settlement is missing');

    const originId = quest.originLocationId || originSettlement.locationId;
    const leadId = `quest-lead-${quest.id}`;

    quest.turnIn ||= {
        locationId: originSettlement.locationId,
        settlementId: originSettlement.id,
        recipient: quest.facts?.sponsor || originSettlement.label
    };

    // In-town contracts resolve directly inside the settlement with zero travel.
    if (quest.inTown === true) {
        quest.destinationId = originId;
        return { placeId: originId, leadId: null };
    }

    // Preserve an already-assigned regional destination on re-entry (e.g. accept).
    const regionMap = state.world?.zones?.[zone]?.regionMap || null;
    if (quest.destinationId && regionMap?.nodes?.[quest.destinationId]) {
        const destLabel = regionNodeDisplayLabel(state, regionMap, quest.destinationId);
        state.leads[leadId] ||= {
            id: leadId,
            kind: 'quest',
            label: `${quest.title}: ${destLabel}`,
            claim: quest.pitch,
            targetType: 'place',
            targetId: quest.destinationId,
            status: 'known'
        };
        return { placeId: quest.destinationId, leadId };
    }

    const wantsSiteInstance =
        quest.contractType === 'site' ||
        (
            quest.isMsq === true &&
            quest.msq?.isClimax !== true &&
            ['defeat_elite', 'rescue_person'].includes(quest.structureV2?.family) &&
            quest.gatesData?.some(g => g.trigger === 'linked_combat')
        );

    const chosenNode = pickQuestTargetNode(state, zone, { needsInstanceSlot: wantsSiteInstance }) ||
        (wantsSiteInstance ? pickQuestTargetNode(state, zone, { needsInstanceSlot: false }) : null);

    if (chosenNode && regionMap) {
        const destLabel = regionNodeDisplayLabel(state, regionMap, chosenNode.id);
        quest.destinationId = chosenNode.id;
        quest.usesQuestInstance = Boolean(wantsSiteInstance && !chosenNode.instanceId);

        state.places[chosenNode.id] ||= {
            id: chosenNode.id,
            label: destLabel,
            zone,
            kind: 'region_wild',
            visited: Boolean(chosenNode.explored)
        };
        state.leads[leadId] ||= {
            id: leadId,
            kind: 'quest',
            label: `${quest.title}: ${destLabel}`,
            claim: quest.pitch,
            targetType: 'place',
            targetId: chosenNode.id,
            status: 'known'
        };
        return { placeId: chosenNode.id, leadId };
    }

    const label = quest.facts?.site || quest.facts?.place || quest.facts?.wreck;
    const destinationLabel =
        typeof label === 'string' && label.trim().length > 0
            ? label
            : `Quest destination, Zone ${zone}`;
    const placeId = `quest-place-${quest.id}`;

    state.places[placeId] ||= {
        id: placeId,
        label: destinationLabel,
        zone,
        kind: 'quest_site',
        visited: false
    };
    state.leads[leadId] ||= {
        id: leadId,
        kind: 'quest',
        label: `${quest.title}: ${destinationLabel}`,
        claim: quest.pitch,
        targetType: 'place',
        targetId: placeId,
        status: 'known'
    };

    if (!state.routeEdges.some(edge =>
        (edge.fromId === originId && edge.toId === placeId) ||
        (edge.fromId === placeId && edge.toId === originId)
    )) {
        state.routeEdges.push({ fromId: originId, toId: placeId, length: 2 });
    }

    quest.destinationId = placeId;
    return { placeId, leadId };
}

/*
 * Creates a branching non-human delve on a quiet regional map node for
 * a combat/site contract or combat MSQ chapter, keeping overland Hidden
 * Delves intact as exploration surprises.
 */
function createQuestInstance(state, quest) {
    if (!quest || quest.instanceId) return state.instances?.[quest?.instanceId] || null;

    const zone = quest.seed?.zone ?? state.zone;
    const regionMap = state.world?.zones?.[zone]?.regionMap || null;
    let mapNode = regionMap?.nodes?.[quest.destinationId] || null;

    // If another instance claimed the originally reserved node before accept, relocate cleanly.
    if (mapNode?.instanceId) {
        const relocated = pickQuestTargetNode(state, zone, { needsInstanceSlot: true });
        if (relocated) {
            quest.destinationId = relocated.id;
            mapNode = relocated;
            const lead = state.leads?.[`quest-lead-${quest.id}`];
            if (lead) lead.targetId = relocated.id;
        } else {
            quest.usesQuestInstance = false;
            return null;
        }
    }

    if (!mapNode) {
        quest.usesQuestInstance = false;
        return null;
    }

    state.instances ||= {};
    state.places ||= {};

    const id = `instance-quest-${quest.id}`;
    if (state.instances[id]) {
        quest.instanceId = id;
        return state.instances[id];
    }

    const knownArchId = state.instances[`instance-z${zone}-known`]?.archetypeId || null;
    let archPool = Object.keys(INSTANCE_ARCHETYPES);
    if (quest.archetype?.id === 'dormant_hazard') {
        archPool = ['pre_calamity_ruin', 'overrun_worksite', 'sealed_reliquary'];
    } else if (quest.archetype?.id === 'missing_person') {
        archPool = ['abandoned_hamlet', 'corrupted_hollow', 'overrun_outpost', 'overrun_worksite'];
    }
    const nonRepeat = archPool.filter(entry => entry !== knownArchId);
    const chosenPool = nonRepeat.length > 0 ? nonRepeat : archPool;
    const archetypeId = chosenPool[roll(state, chosenPool.length) - 1];

    const showdownType = quest.terminalThreat?.kind || 'elite_escort';
    const { topology, rooms } = buildBranchingDelveRooms(state, zone, id, {
        showdownThreat: {
            type: showdownType,
            questId: quest.id,
            targetId: quest.targetId
        }
    });

    const label = `Contract site, Zone ${zone}`;
    const instance = {
        id,
        zone,
        kind: 'quest',
        questId: quest.id,
        archetypeId,
        topology,
        ending: showdownType === 'boss' ? 'boss' : 'elite',
        label,
        entranceId: mapNode.id,
        size: 'branching',
        roomCount: Object.keys(rooms).length,
        status: 'open',
        currentRoomId: null,
        rooms
    };

    state.instances[id] = instance;
    mapNode.instanceId = id;
    mapNode.featureNote = quest.isMsq ? 'Main Story Site' : 'Contract Site';
    state.places[mapNode.id] = {
        ...(state.places[mapNode.id] || {}),
        id: mapNode.id,
        label,
        zone,
        kind: 'instance_entrance',
        instanceId: id,
        visited: Boolean(mapNode.explored)
    };
    quest.instanceId = id;

    return instance;
}

function ensureQuestJournal(state) {
    state.quests ||= {};

    assert(
        state.quests &&
        typeof state.quests === 'object' &&
        !Array.isArray(state.quests),
        'state.quests must be an object'
    );

    for (const bucket of [
        'offered',
        'accepted',
        'completed',
        'failed',
        'declined',
        'abandoned',
        'cancelled'
    ]) {
        state.quests[bucket] ||= [];

        assert(
            Array.isArray(state.quests[bucket]),
            `state.quests.${bucket} must be an array`
        );
    }

    const active = state.activeQuest;

    if (
        active &&
        typeof active === 'object' &&
        typeof active.id === 'string'
    ) {
        const journalQuest = Object.values(state.quests)
            .flatMap(bucket => bucket)
            .find(quest => quest?.id === active.id);

        if (journalQuest) {
            /*
             * JSON reload may separate these objects. The journal owns
             * quest progress; reconnect the selected compatibility pointer
             * to its record rather than overwriting the record with a
             * potentially stale selection.
             */
            state.activeQuest = journalQuest;
        } else {
            /*
             * Import a genuinely journal-less legacy selected quest once.
             * Do not recreate an unsupported/retired quest as an offer.
             */
            const bucket = questJournalBucketForStatus(
                active.status
            );

            if (bucket) {
                state.quests[bucket].push(active);
            }
        }
    }

    return state.quests;
}

function questJournalBucketForStatus(status) {
    return {
        offered: 'offered',
        in_progress: 'accepted',
        complete: 'completed',
        failed: 'failed',
        declined: 'declined',
        abandoned: 'abandoned',
        cancelled: 'cancelled'
    }[status] || null;
}

function removeQuestFromJournal(state, questId) {
    ensureQuestJournal(state);

    for (const bucket of Object.values(state.quests)) {
        const index = bucket.findIndex(
            quest => quest?.id === questId
        );

        if (index >= 0) {
            bucket.splice(index, 1);
        }
    }
}

function saveQuestToJournal(state, quest) {
    assert(
        quest &&
        typeof quest.id === 'string' &&
        quest.id.length > 0,
        'Cannot save a quest without a stable ID'
    );

    const bucket = questJournalBucketForStatus(quest.status);

    assert(
        bucket,
        `Unsupported quest journal status: ${quest.status}`
    );

    removeQuestFromJournal(state, quest.id);
    state.quests[bucket].push(quest);

    if (state.activeQuest?.id === quest.id) {
        state.activeQuest = quest;
    }

    return quest;
}

function findQuestById(state, questId) {
    ensureQuestJournal(state);

    if (questId === undefined || questId === null) {
        return state.activeQuest || null;
    }

    assert(
        typeof questId === 'string' &&
        questId.length > 0,
        'Quest ID must be a non-empty string'
    );

    for (const bucket of Object.values(state.quests)) {
        const quest = bucket.find(
            entry => entry?.id === questId
        );

        if (quest) return quest;
    }

    return null;
}

function resolveQuestSeed(test) {
    assert(test.state && typeof test.state === 'object', 'quest requires state');
    const state = clone(test.state);
    state.inquiries ||= {};
    ensureQuestJournal(state);

    const zone = test.zone ?? state.zone;
    assert(Number.isInteger(zone) && ZONES[zone], `Unknown zone: ${zone}`);

    const issuerSettlement = questIssuerSettlement(state, test);
    assert(issuerSettlement.zone === zone, `Quest issuer ${issuerSettlement.label} is not in Zone ${zone}`);

    const repRecord = state.reputation?.[issuerSettlement.reputationKey];
    assert(repRecord, `No reputation record exists for ${issuerSettlement.label}`);
    const rep = normalizeQuestRepTier(test.repTier || repRecord.tier);
    const inquiryRecord = test.inquiryId !== undefined
        ? state.inquiries?.[`rumor:${test.inquiryId}`]
        : test.socialId !== undefined
            ? state.socialOpportunities?.contacts?.[`${issuerSettlement.id}:${test.socialId}`]
            : null;

    assert(
        [test.inquiryId, test.socialId].filter(v => v !== undefined).length <= 1,
        'Quest offer requires only one named trigger'
    );
    assert(
        (test.inquiryId === undefined && test.socialId === undefined) || inquiryRecord,
        'Unknown locked quest trigger'
    );

    if (inquiryRecord) assert(zone === inquiryRecord.zone, 'Quest zone does not match its locked trigger');

    const trigger = inquiryRecord || state.encounter;
    assert(trigger && typeof trigger === 'object', 'Quest offer requires an encounter or rumor inquiry');

    const sourceSeed = trigger.questSeed;
    assert(
        sourceSeed && ['genuine_unclaimed_quest_or_dungeon_hook', 'system_quest_drop'].includes(sourceSeed.result),
        'Quest offer requires a locked quest-trigger seed'
    );
    assert(trigger.questSeedConsumed !== true, 'This quest trigger was already consumed');

    const channel = sourceSeed.source === 'social'
        ? 'social'
        : sourceSeed.source === 'pack_drop'
            ? 'instance'
            : 'overland';

    let allArchetypes;
    if (test.forcedArchetypeId) {
        const forced = QUEST_ARCHETYPES.find(entry => entry.id === test.forcedArchetypeId);
        assert(forced, `Unknown forced quest archetype: ${test.forcedArchetypeId}`);
        allArchetypes = [{ archetype: forced, scenarios: [...(forced.scenarios || [])] }];
    } else {
        allArchetypes = eligibleQuestArchetypes(state, zone, channel);
    }
    assert(allArchetypes.length > 0, `No authored quest offers are available for Zone ${zone}`);

    state.lastQuestArchetypeBySettlement ||= {};
    const lastArchetypeId = state.lastQuestArchetypeBySettlement[issuerSettlement.id] || null;
    const nonRepeating = allArchetypes.filter(entry => entry.archetype.id !== lastArchetypeId);
    const eligibleArchetypes = nonRepeating.length > 0 ? nonRepeating : allArchetypes;
    const archetypeRoll = roll(state, eligibleArchetypes.length);
    const selectedArchetype = eligibleArchetypes[archetypeRoll - 1];
    const archetype = selectedArchetype.archetype;
    state.lastQuestArchetypeBySettlement[issuerSettlement.id] = archetype.id;

    const authored = buildQuestFacts(state, archetype, zone, selectedArchetype.scenarios);

    const isSiteContract =
        ['local_bounty', 'dormant_hazard'].includes(archetype.id) ||
        (archetype.id === 'missing_person' && authored.variantId === 'abducted');
    const contractType = isSiteContract ? 'site' : 'local';
    const inTown =
        channel === 'social' &&
        Boolean(currentZoneSettlement(state)) &&
        archetype.id === 'field_job' &&
        roll(state, 2) === 1;

    if (inTown) {
        authored.facts.place = issuerSettlement.label;
    }

    const terminalThreat = isSiteContract
        ? { kind: 'elite_escort', zone, roll: null }
        : { kind: 'normal_pack', zone, roll: null };

    if (archetype.id === 'local_bounty') {
        authored.facts.threat = 'the hostile leader and their escort';
    }

    const gates = 1;
    const structureV2 = buildQuestV2PlanForOffer(state, archetype, gates, authored.facts, authored.variantId);
    assert(
        structureV2?.version === 2 && Array.isArray(structureV2.gates) && structureV2.gates.length === gates,
        `New quest archetype ${archetype.id} lacks a complete V2 plan`
    );

    /*
     * Regional wealth determines silver compensation.
     * Equipment progression determines any material or salvage
     * reward. Combat difficulty affects neither directly.
     */
    const silverUnit = zoneContractSilverUnit(state, zone);

    const finalQuestXp = scaledContractXp(
        state.crew.level,
        isSiteContract ? 0.20 : 0.18
    );

    const silverPayout =
        silverUnit * (isSiteContract ? 3 : 2);

    const repSteps = isSiteContract ? 2 : 1;
    // Only the Sealed Pre-Calamity Cache pays a material directly; site
    // contracts salvage matrices from their Elite, and local contracts
    // pay clean XP + silver + Rep.
    let salvage = null;

    if (archetype.id === 'sealed_cache') {
        salvage = makeQuestSalvage(state, zone);
    }

    const questGatesData = clone(structureV2.gates);
    const seed = {
        zone,
        repTier: rep.label,
        archetypeRoll,
        archetypeId: archetype.id,
        variantRoll: authored.variantRoll,
        variantId: authored.variantId,
        scenarioRoll: authored.scenarioRoll,
        source: sourceSeed.source,
        channel,
        sourceRoll: sourceSeed.roll,
        sourceResult: sourceSeed.result,
        terminalThreat
    };

    const zoneSpine = state.world?.zones?.[zone]?.spine;
    let spineTieIn = 'independent';
    if (zoneSpine?.established === true) {
        if (channel === 'social') spineTieIn = roll(state, 10) <= 7 ? 'fallout' : 'ordinary';
        else if (channel === 'overland') spineTieIn = roll(state, 10) <= 4 ? 'ripple' : 'independent';
    }

    const triggerPrefix = inquiryRecord
        ? (test.socialId !== undefined
            ? `social-${issuerSettlement.id}-${inquiryRecord.id}`
            : `rumor-${inquiryRecord.id}`)
        : state.encounter.id;

    const titlePrefix = inTown
        ? 'Town Contract'
        : isSiteContract
            ? 'Site Contract'
            : 'Local Contract';

    const problemLens = !isSiteContract && !test.forcedArchetypeId
        ? pickQuestProblemLens(state, { sidequest: true })
        : null;

    const quest = {
        id: `quest-${triggerPrefix}-${archetypeRoll}-${archetype.id}`,
        title: `${titlePrefix} · ${archetype.label}`,
        rank: null,
        contractType,
        inTown,
        ...(problemLens ? { problemLens } : {}),
        archetype: { id: archetype.id, label: archetype.label },
        variant: authored.variantId ? { id: authored.variantId } : null,
        gates,
        gatesData: questGatesData,
        structureV2,
        status: 'offered',
        seed,
        pitch: authored.pitch,
        facts: authored.facts,
        coreTruth: authored.truth,
        currentGate: { ...questGatesData[0] },
        objectiveResolution: null,
        payout: {
            xp: finalQuestXp,
            silver: silverPayout,
            repSteps,
            xpBasisType: 'next_xp_fraction'
        },
        salvage,
        terminalThreat: {
            kind: terminalThreat.kind,
            zone: terminalThreat.zone,
            revealed: false,
            resolved: false
        },
        town: issuerSettlement.reputationKey,
        originSettlementId: issuerSettlement.id,
        originLocationId: issuerSettlement.locationId,
        repTierAtOffer: rep.label,
        requiresDelivery: !['sealed_cache', 'field_job'].includes(archetype.id),
        spineTieIn,
        targetId: null
    };

    quest.targetId = `quest-target-${quest.id}`;
    for (const gate of quest.gatesData) {
        if (gate.trigger === 'linked_combat') gate.linkedTargetId = quest.targetId;
    }
    if (quest.currentGate?.trigger === 'linked_combat') {
        quest.currentGate.linkedTargetId = quest.targetId;
    }

    /*
     * Wilderness discoveries belong to the ground where the crew
     * encountered them. A rumor has already supplied the journey.
     * Lock this at offer time so delayed acceptance cannot move it.
     * Settlement proposals and MSQ chapters retain their own routing.
     */
    const discoveryNode =
        state.world?.zones?.[zone]?.regionMap?.nodes?.[state.currentLocationId];

    if (
        channel === 'overland' &&
        ['overland', 'rumor'].includes(sourceSeed.source) &&
        discoveryNode?.kind === 'wild' &&
        !discoveryNode.instanceId &&
        discoveryNode.id !== reservedRegionalObjectiveId(state, zone)
    ) {
        quest.destinationId = discoveryNode.id;
        quest.usesQuestInstance = isSiteContract;
        quest.discoveredOnSite = true;
    }

    registerQuestDestination(state, quest);
    saveQuestToJournal(state, quest);
    if (!state.activeQuest || !['offered', 'in_progress'].includes(state.activeQuest.status)) {
        state.activeQuest = quest;
    }

    prepareRetrievalQuestDiscovery(quest);
    prepareV2QuestDiscoveries(quest);
    validateRetrievalQuestDiscoveries(quest);

    trigger.questSeedConsumed = true;
    return { ok: true, created: true, quest, state };
}

/*
 * Retrieval offers must be complete when created. Validate their authored
 * requirements before consuming the trigger or saving the offer.
 *
 * This validates new offers only. Existing saved quests retain their locked
 * records and are not rewritten or rerolled by this check.
 */
function validateRetrievalQuestDiscoveries(quest) {
    if (quest.structureV2?.family !== 'retrieve_item') {
        return;
    }

    const discoveries = quest.discoveries || [];

    for (const gate of quest.gatesData) {
        if (gate.trigger !== 'discovery') continue;

        const discovery = discoveries.find(
            item => item.id === gate.requiredDiscoveryId
        );

        assert(
            discovery,
            `Retrieval gate ${gate.step} has no authored discovery`
        );

        assert(
            discovery.locationId === quest.destinationId &&
            typeof discovery.hidingPlace === 'string' &&
            discovery.hidingPlace.trim().length > 0 &&
            typeof discovery.significance === 'string' &&
            discovery.significance.trim().length > 0,
            `Retrieval gate ${gate.step} has incomplete discovery details`
        );

        assert(
            gate.requiredDiscoveryState === 'acquired' &&
            discovery.acquisitionPolicy === 'auto_on_reveal',
            `Retrieval gate ${gate.step} has incompatible acquisition rules`
        );
    }

    const finalGate = quest.gatesData.at(-1);
    const cargo = discoveries.find(
        item => item.id === quest.turnIn?.discoveryId
    );

    assert(
        finalGate?.stage === 'recover' &&
        finalGate.decisive === true &&
        cargo?.kind === 'quest_item' &&
        finalGate.requiredDiscoveryId === cargo.id,
        'Retrieval quest must recover and deliver the same authored cargo'
    );
}

function prepareRetrievalQuestDiscovery(quest) {
    if (
        quest?.structureV2?.family !== 'retrieve_item' ||
        !quest.destinationId
    ) {
        return null;
    }

    const type = quest.archetype?.id;
    const place = quest.facts?.place || 'the target site';
    const evidence = quest.facts?.evidence || 'signs at the site';
    const obstacle = quest.facts?.obstacle || 'the site obstacle';

    const specs = {
        sealed_cache: {
            subject: quest.facts?.cache,
            clue: 'cache-clue',
            approach: 'cache-approach',
            access: 'cache-release',
            final: 'sealed-cache',
            action: 'open_sealed_cache',
            cargo: false,
            finalSig: 'Opening and claiming this stash completes the contract immediately.'
        },
        field_job: {
            subject: quest.facts?.task,
            clue: 'open-clue',
            approach: 'open-approach',
            access: 'open-access',
            final: 'field-job-done',
            action: 'complete_field_job',
            cargo: false,
            finalSig: 'Completing this on-site task finishes the contract immediately.'
        },
        courier_recovery: {
            subject: quest.facts?.item,
            clue: 'open-clue',
            approach: 'open-approach',
            access: 'open-access',
            final: 'recovered-item',
            action: 'recover_item',
            cargo: quest.requiresDelivery !== false,
            ...(quest.requiresDelivery === false
                ? { finalSig: 'Securing this component, manual, or countermeasure completes this chapter immediately—no town handover required.' }
                : {})
        }
    };

    const spec = specs[type];
    if (!spec) return null;

    const subject = spec.subject || 'the objective';
    quest.discoveries ||= [];
    quest.turnIn ||= {
        locationId: quest.originLocationId,
        settlementId: quest.originSettlementId,
        recipient: spec.cargo ? (quest.facts?.sponsor || 'the sponsor') : 'System'
    };

    const definitions = {
        locate: {
            suffix: spec.clue,
            kind: 'evidence',
            name: `Lead pointing to ${subject}`,
            hidingPlace: `${evidence} at ${place}`,
            significance: `Pinpoints where ${subject} can be handled.`
        },
        reach_inner_site: {
            suffix: spec.approach,
            kind: 'evidence',
            name: `Way past ${obstacle}`,
            hidingPlace: `within ${place}`,
            significance: `Clears or bypasses ${obstacle} to reach ${subject}.`
        },
        find_access: {
            suffix: spec.access,
            kind: 'evidence',
            name: `Means to access ${subject}`,
            hidingPlace: `at ${place}`,
            significance: `Gives direct access to complete or recover ${subject}.`
        },
        recover: {
            suffix: spec.final,
            kind: 'quest_item',
            name: subject,
            hidingPlace: `at ${place}, beyond ${obstacle}`,
            significance:
                spec.finalSig ||
                `Must be brought back to ${quest.turnIn.recipient || 'the sponsor'}.`,
            requiredAction: spec.action,
            questCargo: spec.cargo
        }
    };

    for (const gate of quest.gatesData) {
        const def = definitions[gate.stage];
        if (!def || gate.trigger !== 'discovery') continue;

        const id = `${quest.id}-${def.suffix}`;
        let discovery = quest.discoveries.find(item => item.id === id);

        if (!discovery) {
            discovery = {
                id,
                kind: def.kind,
                name: def.name,
                locationId: quest.destinationId,
                state: 'hidden',
                acquisitionPolicy: 'auto_on_reveal',
                hidingPlace: def.hidingPlace,
                significance: def.significance,
                ...(def.requiredAction ? { requiredAction: def.requiredAction } : {}),
                ...(def.questCargo ? { questCargo: true } : {})
            };
            quest.discoveries.push(discovery);
        } else if (discovery.state === 'hidden') {
            discovery.locationId = quest.destinationId;
        }

        gate.requiredDiscoveryId = id;
        gate.requiredDiscoveryState = 'acquired';

        if (quest.currentGate?.step === gate.step) {
            quest.currentGate.requiredDiscoveryId = id;
            quest.currentGate.requiredDiscoveryState = 'acquired';
        }
    }

    const finalId = `${quest.id}-${spec.final}`;
    assert(
        quest.discoveries.some(item => item.id === finalId),
        `${type} has no final discovery`
    );

    quest.turnIn.discoveryId = finalId;
    return quest.discoveries.find(item => item.id === finalId);
}

 function prepareV2QuestDiscoveries(quest) {
    const family = quest?.structureV2?.family;

    if (
        quest?.status !== 'in_progress' ||
        !['defeat_elite', 'rescue_person'].includes(family) ||
        !quest.destinationId
    ) {
        return null;
    }

    quest.discoveries ||= [];

    function bind(stage, definition) {
        const gate = quest.gatesData.find(
            entry =>
                entry.stage === stage &&
                entry.trigger === 'discovery'
        );

        if (!gate) return null;

        const id = `${quest.id}-${definition.suffix}`;
        let discovery = quest.discoveries.find(
            item => item.id === id
        );

        if (!discovery) {
            discovery = {
                id,
                kind: 'evidence',
                name: definition.name,
                locationId: quest.destinationId,
                state: 'hidden',
                acquisitionPolicy: 'auto_on_reveal',
                hidingPlace: definition.hidingPlace,
                significance: definition.significance
            };
            quest.discoveries.push(discovery);
        } else if (discovery.state === 'hidden') {
            discovery.locationId = quest.destinationId;
        }

        gate.requiredDiscoveryId = id;
        gate.requiredDiscoveryState = 'acquired';

        if (quest.currentGate?.step === gate.step) {
            quest.currentGate.requiredDiscoveryId = id;
            quest.currentGate.requiredDiscoveryState = 'acquired';
        }

        return discovery;
    }

    const target =
        family === 'rescue_person'
            ? quest.facts.person
            : quest.structureV2.facts.target;

    const trail = bind('track', {
        suffix: 'target-trail',
        name: `Fresh signs of ${target}`,
        hidingPlace:
            quest.facts?.evidence ||
            'among the recent signs at the quest site',
        significance:
            `The signs show the route taken by ${target}.`
    });
    if (family === 'defeat_elite') {
        /*
         * Longer structures stay at the established quest destination.
         * These are local discoveries, not repeat arrivals or new map nodes.
         * Finding the target reveals the linked fight through clear_gate;
         * it does not engage or defeat that encounter.
         */
        const targetName = quest.structureV2.facts.target;

        const lair = bind('reach_lair', {
            suffix: 'lair-route',
            name: `Route to ${targetName}'s lair`,
            hidingPlace:
                quest.facts?.evidence ||
                'among the signs at the quest site',
            significance:
                `The signs establish a route through ${quest.facts?.obstacle || 'the site'} toward ${targetName}.`
        });

        const foundTarget = bind('find_target', {
            suffix: 'target-location',
            name: `Location of ${targetName}`,
            hidingPlace:
                `at ${quest.structureV2.facts.lair}`,
            significance:
                `The signs establish where ${targetName} can be confronted.`
        });

        return trail || lair || foundTarget;
    }

    const variantId = quest.variant?.id;

    assert(
        variantId === 'lost' || variantId === 'abducted',
        'Missing Person requires a saved lost or abducted variant'
    );

    const lair = bind('reach_lair', {
        suffix: 'holding-place',
        name: `Way to ${target}'s holding place`,
        hidingPlace: `along the trail beyond ${quest.facts.place}`,
        significance:
            `The signs establish a way past ${quest.facts.obstacle}.`
    });

    const person = bind('find_person', {
        suffix: 'missing-person',
        name: `Found ${target}`,
        hidingPlace:
            variantId === 'lost'
                ? `beyond ${quest.facts.evidence}`
                : `at the established holding place beyond ${quest.facts.place}`,
        significance:
            variantId === 'lost'
                ? `${target} is alive and can return to ${quest.turnIn.recipient}.`
                : `${target} is alive, but the linked threat still holds them.`
    });

    return person || trail || lair;
}


function advanceQuestFromDiscovery(state, discovery, questId) {
    assert(
        typeof questId === 'string' &&
        questId.length > 0,
        'Discovery progression requires an explicit questId'
    );

    const quest = findQuestById(state, questId);
    const gate = quest?.currentGate;
    const requiredState = gate?.requiredDiscoveryState || 'acquired';

    const satisfied =
        gate?.requiredDiscoveryId === discovery.id &&
        (
            discovery.state === requiredState ||
            (
                requiredState === 'found' &&
                discovery.state === 'acquired'
            )
        );

    if (!satisfied) {
        return { state, questGate: null };
    }

    assert(
        !['active', 'spotted'].includes(state.encounter?.status),
        'Resolve or avoid the encounter before completing this gate'
    );

    const evidence =
        `Secured ${discovery.name} at ` +
        `${state.places?.[discovery.locationId]?.label ||
            discovery.locationId}.`;

    if (gate.step < quest.gates) {
        const progression = resolveQuestAction({
            state,
            questId,
            action: 'clear_gate',
            objectiveCompleted: true,
            completionEvidence: evidence
        });

                return {
            state: progression.state,
            questGate: {
                questId: quest.id,
                completed: progression.completedGate,
                next: progression.nextGate,
                linkedEncounter: progression.linkedEncounter || null
            }
        };
    }

    if (quest.objectiveResolution) {
        return { state, questGate: null };
    }

    const progression = resolveQuestAction({
        state,
        questId,
        action: 'resolve_objective',
        objectiveCompleted: true,
        objectiveRoute:
            gate.mode === 'combat_twist_showdown'
                ? 'combat'
                : gate.mode === 'brain_social_heist'
                    ? 'heist'
                    : 'other',
        completionEvidence: evidence
    });

    const updatedQuest = findQuestById(
        progression.state,
        questId
    );
    updatedQuest.completedGates ||= [];

    if (!updatedQuest.completedGates.some(item => item.step === gate.step)) {
        updatedQuest.completedGates.push({
            ...gate,
            completionEvidence: evidence
        });
    }
    // resolve_objective completes ordinary quests immediately and creates
    // the safety-return lead itself for Missing Person quests.
    return {
        state: progression.state,
        questGate: {
            questId,
            completed: clone(gate),
            next: null,
            objectiveSecured: true,
            questCompletion: progression.questCompletion || null
        }
    };
}

function findQuestByDiscoveryId(state, discoveryId) {
    assert(
        typeof discoveryId === 'string' &&
        discoveryId.length > 0,
        'Quest discovery requires a stable discovery ID'
    );

    const journal = ensureQuestJournal(state);
    const matches = journal.accepted.filter(
        quest =>
            quest?.status === 'in_progress' &&
            quest.discoveries?.some(
                discovery => discovery.id === discoveryId
            )
    );

    assert(
        matches.length <= 1,
        `Discovery ${discoveryId} belongs to multiple quests`
    );

    return matches[0] || null;
}

function resolveQuestEvent(test) {
    assert(
        test.state &&
        typeof test.state === 'object',
        'Quest event requires state'
    );

    const state = clone(test.state);
    ensureQuestJournal(state);

    const quest =
        test.questId !== undefined
            ? findQuestById(state, test.questId)
            : findQuestByDiscoveryId(state, test.questItemId);

    /*
     * On-site contracts (field_job, sealed_cache) complete immediately on
     * their decisive FOUND event and move into journal.completed. A
     * duplicate render notification for the same assistant reply must
     * return a no-op instead of rejecting as missing.
     */
    if (test.event === 'found') {
        const completedOwner =
            quest?.status === 'complete'
                ? quest
                : !quest && test.questId === undefined
                    ? state.quests.completed.find(
                        entry =>
                            entry?.status === 'complete' &&
                            entry.discoveries?.some(
                                item => item.id === test.questItemId
                            )
                    )
                    : null;

        const completedDiscovery = completedOwner?.discoveries?.find(
            item => item.id === test.questItemId
        );

        if (
            completedDiscovery &&
            ['acquired', 'delivered'].includes(completedDiscovery.state)
        ) {
            return {
                ok: true,
                created: false,
                action: 'quest_event',
                event: test.event,
                discovery: clone(completedDiscovery),
                state
            };
        }
    }

    assert(
        quest?.status === 'in_progress',
        test.questId !== undefined
            ? `Quest ${test.questId} is not in progress`
            : `No in-progress quest owns discovery ${test.questItemId}`
    );

    return resolveSelectedQuestEvent({
        ...test,
        questId: quest.id,
        state
    });
}

function resolveSelectedQuestEvent(test) {
    assert(
        test.state && typeof test.state === 'object',
        'Quest event requires state'
    );

    const state = clone(test.state);
    ensureQuestJournal(state);

    assert(
        typeof test.questId === 'string' &&
        test.questId.length > 0,
        'Quest event requires an explicit questId'
    );

    const quest = findQuestById(state, test.questId);

    assert(
        quest?.status === 'in_progress',
        `Quest ${test.questId} is not in progress`
    );

    assert(
        test.event === 'found',
        `Unsupported quest discovery event: ${test.event}`
    );

    /*
     * Older saved Missing Cargo quests may reach the recovery gate
     * without its authored cargo ID copied onto currentGate. Re-run the
     * idempotent preparation after selecting the owning quest so the
     * search action can be authorized and validated.
     */
    if (quest.structureV2?.family === 'retrieve_item') {
        prepareRetrievalQuestDiscovery(quest);
    }

    const discovery = (quest.discoveries || []).find(
        item => item.id === test.questItemId
    );

    assert(discovery, 'Unknown authored quest discovery');
    const visitedSiteFallback =
        test.allowVisitedFallback === true &&
        state.places?.[discovery.locationId]?.visited === true;
    assert(
        test.fromPendingFlush === true ||
        visitedSiteFallback ||
        state.currentLocationId === discovery.locationId,
        'Quest discovery is at the wrong location'
    );

    // Repeated message/render events must not acquire or advance twice.
    if (discovery.state === 'acquired') {
        return {
            ok: true,
            created: false,
            action: 'quest_event',
            event: test.event,
            discovery: clone(discovery),
            state
        };
    }

    const gate = quest.currentGate;
    const allowedIds = [
        ...(gate?.discoveryIds || []),
        ...(gate?.requiredDiscoveryId
            ? [gate.requiredDiscoveryId]
            : [])
    ];

    assert(
        allowedIds.includes(discovery.id),
        'Discovery is not authorized for the current gate'
    );

    assert(
        ['hidden', 'searched', 'found'].includes(discovery.state),
        `Cannot find discovery from state ${discovery.state}`
    );

    /*
     * All GM-authored discoveries belong to the retained reply.
     * This includes cargo recovery, locating a missing person and
     * intermediate discoveries, not merely immediate payouts.
     *
     * The interceptor commits retained discoveries before queued
     * movement, allowing a return journey to recognize its passenger
     * or cargo. Manual player confirmations remain immediate.
     */
    if (test.deferCompletion === true) {
        state.pendingQuestCompletions ||= [];

        const pendingId = `found:${discovery.id}`;
        const existingPending = state.pendingQuestCompletions.find(
            entry => entry.id === pendingId
        );
        if (existingPending) {
            const metaChanged = Boolean(
                test.replyMeta &&
                (
                    existingPending.replyMeta?.replySlot !== test.replyMeta.replySlot ||
                    existingPending.replyMeta?.swipeId !== test.replyMeta.swipeId
                )
            );
            if (metaChanged) {
                existingPending.replyMeta = clone(test.replyMeta);
            }
            return {
                ok: true,
                created: metaChanged,
                deferred: true,
                action: 'quest_event',
                event: 'found',
                questId: quest.id,
                discovery: clone(discovery),
                state
            };
        }

        state.pendingQuestCompletions.push({
            id: pendingId,
            kind: 'quest_event',
            event: 'found',
            questId: quest.id,
            questItemId: discovery.id,
            ...(test.replyMeta ? { replyMeta: clone(test.replyMeta) } : {})
        });

        return {
            ok: true,
            created: true,
            deferred: true,
            action: 'quest_event',
            event: 'found',
            questId: quest.id,
            discovery: clone(discovery),
            state
        };
    }

    discovery.state = discovery.acquisitionPolicy === 'auto_on_reveal'
        ? 'acquired'
        : 'found';

    const progression = advanceQuestFromDiscovery(
        state,
        discovery,
        quest.id
    );

    if (Array.isArray(progression.state.pendingQuestCompletions)) {
        progression.state.pendingQuestCompletions =
            progression.state.pendingQuestCompletions.filter(
                entry => entry.id !== `found:${discovery.id}`
            );
    }

    const updatedQuest = findQuestById(
        progression.state,
        quest.id
    );

    const updatedDiscovery = updatedQuest?.discoveries?.find(
        item => item.id === discovery.id
    );

    assert(
        updatedQuest && updatedDiscovery,
        `Discovery progression lost quest ${quest.id} or item ${discovery.id}`
    );

    /*
     * Crew Knowledge records what was actually exposed, not hidden quest
     * preparation or a SEARCHED prerequisite. The discovery ID makes this
     * observation stable across duplicate notifications and reloads.
     */
    recordCrewKnowledge(progression.state, {
        id: `knowledge-quest-discovery-${updatedDiscovery.id}`,
        kind: 'quest_discovery',
        knowledgeType: 'observation',
        certainty: 'engine_established',
        summary:
            `Found ${updatedDiscovery.name}. ${updatedDiscovery.significance}`,
        source: {
            id: quest.id,
            type: 'quest'
        },
        learnedAtLocationId: updatedDiscovery.locationId,
        learnedAtZone:
            progression.state.places?.[updatedDiscovery.locationId]?.zone ??
            progression.state.zone
    });

    return {
        ok: true,
        created: true,
        action: 'quest_event',
        event: 'found',
        questId: quest.id,
        quest: clone(updatedQuest),
        discovery: clone(updatedDiscovery),
        questGate: progression.questGate,
        state: progression.state
    };
}

/*
 * QUEST DELIVERY MODEL
 *
 * Field objective completion and quest delivery are separate:
 *
 * 1. The extension detects that the field objective and cargo are secured.
 * 2. Returning to quest.turnIn.locationId sets deliveryReady, but does not
 *    pay rewards or mark the quest complete.
 * 3. The narrator stages the fictional handoff with the quest giver.
 * 4. The assistant may emit the validated protocol event:
 *
 *    <AETHERMOOR:DELIVERED quest_id=...>
 *
 * 5. The extension validates quest ID, location, acquired cargo, and
 *    deliveryReady, then completes the quest and applies rewards exactly once.
 *
 * The LLM never supplies XP, silver, reputation, loot, or quest identity.
 * It only confirms the fictional handoff after the extension has made it
 * mechanically eligible.
 *
 * Future HUD work:
 * Mechanical state should eventually render the HUD directly from saved
 * state. Until then, completion packets provide the next narrator reply
 * with authoritative post-delivery values.
 */


function resolveQuestAction(test) {
    assert(test.state && typeof test.state === 'object', 'quest action requires state');
    const state = clone(test.state);
    ensureQuestJournal(state);

    const quest = findQuestById(state, test.questId);
    assert(
        quest && typeof quest === 'object',
        test.questId != null ? `Unknown quest ID: ${test.questId}` : 'No selected quest'
    );
    assert(
        ['accept', 'decline', 'cancel', 'fail', 'clear_gate', 'resolve_objective', 'complete'].includes(test.action),
        `Unsupported quest action: ${test.action}`
    );

    /*
     * The regional storyline owns its single physical Boss.
     * Declining or cancelling a chapter would orphan its progression
     * and potentially leave a permanently sealed Boss Chamber.
     * Offers can remain delayed; accepted chapters remain available.
     * Explicit failure retains the existing fail-forward policy.
     */
    if (quest.isMsq === true) {
        assert(
            !['decline', 'cancel'].includes(test.action),
            'Main Story chapters cannot be discarded. Leave the chapter in the journal until you are ready.'
        );
    }

    state.inventory ||= {};
    state.inventory.bagReserves ||= [];
    state.inventory.activeTradeListings ||= [];

    const result = {
        ok: true,
        action: test.action,
        questId: quest.id,
        quest,
        rewards: { xp: 0, silver: 0, repSteps: 0, loot: [] },
        state
    };

    // Shared cleanup when a quest closes (declined, cancelled, failed, or completed).
    // MSQ chapters fail forward (advanceMsq = true) so a failed chapter never bricks the zone arc.
    function finalizeQuestClosure(advanceMsq) {
        if (quest.isMsq === true) {
            const msqZone = quest.msq?.zone ?? quest.seed?.zone ?? state.zone;
            const msq = state.world?.zones?.[msqZone]?.msq;
            if (msq) {
                msq.activeQuestId = null;
                if (advanceMsq) {
                    msq.completedChapters = Math.max(Number(msq.completedChapters || 0), Number(quest.msq?.chapter || 0));
                    if (quest.msq?.isClimax || quest.msq?.phase === 'finale' || msq.completedChapters >= msq.totalChapters) {
                        msq.status = quest.status === 'failed' ? 'failed' : 'completed';
                        msq.pendingBeatDelay = 0;
                    } else {
                        msq.pendingBeatDelay = 1;
                    }
                } else {

                    msq.status = 'declined';
                }
            }
        }
        if (quest.instanceId && ['declined', 'cancelled', 'failed'].includes(quest.status)) {
            const linkedSite = state.instances?.[quest.instanceId];

            if (
                linkedSite?.bossBoundQuestId === quest.id &&
                linkedSite.rooms?.boss_chamber?.threatStatus !== 'cleared'
            ) {
                linkedSite.bossBoundQuestId = null;
                linkedSite.rooms.boss_chamber.requiresClimaxBinding = true;

                if (linkedSite.questId === quest.id) {
                    delete linkedSite.questId;
                }
            }

            if (linkedSite?.rooms) {
                for (const room of Object.values(linkedSite.rooms)) {
                    if (room?.threat?.questId === quest.id) {
                        delete room.threat.questId;
                        delete room.threat.targetId;
                    }
                    if (room?.encounterBlueprint?.questTerminal?.questId === quest.id) {
                        delete room.encounterBlueprint.questTerminal;
                    }
                }

                /*
                 * Abandoning a contract does not erase a physical site.
                 * Preserve exploration, threats, loot, names and topology.
                 * It becomes an ordinary discovered delve, not a newly
                 * discovered Hidden Instance or a free achievement.
                 * Regional climax sites retain their own binding rules.
                 */
                if (
                    linkedSite.kind === 'quest' &&
                    linkedSite.questId === quest.id &&
                    quest.msq?.isClimax !== true
                ) {
                    linkedSite.kind = 'delve';
                    linkedSite.formerQuestId = quest.id;
                    delete linkedSite.questId;

                    if (linkedSite.presentation?.established !== true) {
                        linkedSite.label =
                            `Discovered site, Zone ${linkedSite.zone}`;
                    }

                    const node = state.world?.zones?.[linkedSite.zone]
                        ?.regionMap?.nodes?.[linkedSite.entranceId];
                    const place = state.places?.[linkedSite.entranceId];

                    if (node?.instanceId === linkedSite.id) {
                        node.featureNote = 'Discovered Site';
                    }
                    if (place?.instanceId === linkedSite.id) {
                        place.label = linkedSite.label;
                        place.kind = 'instance_entrance';
                    }
                }
            }
        }
        for (const lead of Object.values(state.leads || {})) {
            if (lead.id === `quest-return-${quest.id}` || lead.id === `quest-lead-${quest.id}`) {
                lead.status = 'resolved';
            }
        }
        if (Array.isArray(state.pendingQuestCompletions)) {
            state.pendingQuestCompletions = state.pendingQuestCompletions.filter(
                entry => entry.questId !== quest.id
            );
        }
        if (state.activeQuest?.id === quest.id) state.activeQuest = null;
    }

    if (test.action === 'accept') {
        assert(quest.status === 'offered', `Quest cannot be accepted from status ${quest.status}`);
        const selectedQuestIsInProgress = state.activeQuest?.status === 'in_progress';

        let relocatedFromTown = false;
        if (quest.isMsq === true && quest.msq?.offerNarrated === false) {
            const atSettlementNow = Boolean(currentZoneSettlement(state));
            quest.msq.offeredAtSettlement = atSettlementNow;
            if (quest.inTown === true && !atSettlementNow) {
                quest.inTown = false;
                quest.destinationId = null;
                relocatedFromTown = true;
            }
            quest.msq.offerNarrated = true;
            result.introduceMsqOffer = true;
        }

        // If a delayed Climax was bound to the Zone Dungeon and its Boss was
        // cleared before acceptance, detach and fall back to a fresh climax site.
        if (quest.instanceId) {
            const boundSite = state.instances?.[quest.instanceId];
            const bossRoom = boundSite?.rooms?.boss_chamber;
            if (
                bossRoom?.threatStatus === 'cleared' &&
                quest.terminalThreat?.resolved !== true
            ) {
                if (bossRoom.threat?.questId === quest.id) {
                    delete bossRoom.threat.questId;
                    delete bossRoom.threat.targetId;
                }
                if (bossRoom.encounterBlueprint?.questTerminal?.questId === quest.id) {
                    delete bossRoom.encounterBlueprint.questTerminal;
                }
                quest.instanceId = null;
                quest.destinationId = null;
                quest.usesQuestInstance = true;
                if (state.leads?.[`quest-lead-${quest.id}`]) {
                    delete state.leads[`quest-lead-${quest.id}`];
                }
            }
        }

        registerQuestDestination(state, quest);
        if (relocatedFromTown && quest.destinationId) {
            const zone = quest.seed?.zone ?? state.zone;
            const regionMap = state.world?.zones?.[zone]?.regionMap || null;
            const newPlace = regionMap?.nodes?.[quest.destinationId]
                ? regionNodeDisplayLabel(state, regionMap, quest.destinationId)
                : (state.places?.[quest.destinationId]?.label || 'a nearby regional site');
            if (quest.facts) quest.facts.place = newPlace;
            if (quest.structureV2?.facts && 'destination' in quest.structureV2.facts) {
                quest.structureV2.facts.destination = newPlace;
            }
            const taskSubject = quest.facts?.task || quest.facts?.item || 'the objective';
            const refreshedObj = `Recover ${taskSubject} from ${newPlace}.`;
            if (quest.currentGate) quest.currentGate.objective = refreshedObj;
            if (quest.gatesData?.[0]) quest.gatesData[0].objective = refreshedObj;
            for (const disc of quest.discoveries || []) {
                disc.locationId = quest.destinationId;
                if (typeof disc.hidingPlace === 'string') {
                    disc.hidingPlace = `at ${newPlace}, beyond ${quest.facts?.obstacle || 'the site obstacle'}`;
                }
            }
        }

        const acceptingClimax =
            quest.isMsq === true &&
            (
                quest.msq?.isClimax === true ||
                quest.msq?.phase === 'finale'
            );

        quest.status = 'in_progress';

        if (acceptingClimax) {
            linkClimaxToZoneDungeon(state, quest);
        } else if (
            quest.usesQuestInstance === true &&
            !quest.instanceId
        ) {
            createQuestInstance(state, quest);
        }

        if (!selectedQuestIsInProgress) state.activeQuest = quest;

        if (quest.structureV2?.version === 2) {
            prepareRetrievalQuestDiscovery(quest);
            prepareV2QuestDiscoveries(quest);

            for (const gate of quest.gatesData) {
                if (gate.trigger !== 'discovery') continue;
                const discovery = quest.discoveries?.find(item => item.id === gate.requiredDiscoveryId);
                assert(
                    discovery &&
                    gate.requiredDiscoveryState === 'acquired' &&
                    discovery.locationId === quest.destinationId &&
                    discovery.acquisitionPolicy === 'auto_on_reveal' &&
                    typeof discovery.hidingPlace === 'string' && discovery.hidingPlace.trim().length > 0 &&
                    typeof discovery.significance === 'string' && discovery.significance.trim().length > 0,
                    `Quest ${quest.id} has no complete authored discovery for gate ${gate.step}`
                );
            }
        }

        saveQuestToJournal(state, quest);
        return result;
    }

    if (test.action === 'decline') {
        assert(quest.status === 'offered', `Quest cannot be declined from status ${quest.status}`);
        quest.status = 'declined';
        saveQuestToJournal(state, quest);
        finalizeQuestClosure(false);
        return result;
    }

    assert(quest.status === 'in_progress', `Quest action requires an in-progress quest, got ${quest.status}`);

    if (test.action === 'cancel' || test.action === 'fail') {
        assert(
            !['active', 'spotted'].includes(state.encounter?.status),
            'Resolve, avoid, or flee the encounter before closing the quest'
        );

        const isCancel = test.action === 'cancel';
        quest.status = isCancel ? 'cancelled' : 'failed';
        quest.cancelledAtGate = isCancel ? quest.currentGate?.step || null : undefined;
        quest.failedAtGate = !isCancel ? quest.currentGate?.step || null : undefined;
        quest.cancelReason = isCancel ? test.reason || null : undefined;
        quest.failReason = !isCancel ? test.reason || null : undefined;

        // Stop travel undertaken solely for this quest while preserving route position.
        const journey = state.currentJourney;
        const anotherQuestUsesDestination = state.quests.accepted.some(entry =>
            entry.id !== quest.id &&
            entry.status === 'in_progress' &&
            !entry.objectiveResolution &&
            entry.destinationId === journey?.destinationId
        );

        if (
            journey &&
            (journey.questId === quest.id ||
                (!journey.questId && journey.destinationId === quest.destinationId && !anotherQuestUsesDestination))
        ) {
            state.currentPosition =
                positionAfterSegments(journeyLegs(journey), journey.completedSegments) ||
                state.currentPosition ||
                { nodeId: state.currentLocationId };
            state.currentJourney = null;
        }

        saveQuestToJournal(state, quest);
        finalizeQuestClosure(!isCancel);
        return result;
    }

    if (test.action === 'clear_gate') {
        assert(
            Array.isArray(quest.gatesData) && quest.gatesData.length === quest.gates,
            'This legacy quest has no engine-authored gate plan'
        );
        assert(quest.currentGate?.step < quest.gates, 'Last gate must use resolve_objective before complete');
        assert(test.objectiveCompleted === true, 'Gate clearance requires objectiveCompleted: true');
        assert(
            typeof test.completionEvidence === 'string' && test.completionEvidence.trim().length > 0,
            'Gate clearance requires completionEvidence'
        );
        assert(state.encounter?.status !== 'active', 'Resolve or flee the active encounter first');

        const completedGate = { ...quest.currentGate, completionEvidence: test.completionEvidence.trim() };
        quest.completedGates ||= [];
        quest.completedGates.push(completedGate);

        quest.currentGate = { ...quest.gatesData[completedGate.step] };
        result.completedGate = completedGate;
        result.nextGate = { ...quest.currentGate };

        if (
            quest.currentGate.trigger === 'linked_combat' &&
            ['defeat_elite', 'rescue_person'].includes(quest.structureV2?.family)
        ) {
            const spawned = spawnEncounter({
                state,
                questId: quest.id,
                encounterType: 'quest_terminal',
                encounterId: `quest-terminal-${quest.id}`
            });
            state.rngState = spawned.state.rngState;
            state.encounter = spawned.encounter;
            state.encounter.status = 'spotted';
            state.encounter.questTerminal.targetId = quest.targetId;

            quest.terminalThreat.revealed = true;
            quest.terminalThreat.resolved = false;
            quest.terminalThreat.encounterId = state.encounter.id;
            quest.terminalThreat.targetId = quest.targetId;

            const leadFoe = state.encounter.foes[0];
            result.linkedEncounter = {
                id: state.encounter.id,
                targetId: quest.targetId,
                status: 'spotted',
                role: leadFoe?.role,
                level: leadFoe?.level,
                hp: leadFoe?.hp,
                maxHp: leadFoe?.maxHp
            };
        }

        return result;
    }

    if (test.action === 'resolve_objective') {
        assert(quest.currentGate?.step === quest.gates, 'Reach the final quest gate before resolving its objective');
        assert(!quest.objectiveResolution, 'Quest objective has already been resolved');
        assert(test.objectiveCompleted === true, 'Objective resolution requires objectiveCompleted: true');
        assert(
            typeof test.completionEvidence === 'string' && test.completionEvidence.trim().length > 0,
            'Objective resolution requires completionEvidence'
        );
        assert(
            ['combat', 'heist', 'negotiation', 'other'].includes(test.objectiveRoute),
            'Objective resolution requires a supported objectiveRoute'
        );
        assert(state.encounter?.status !== 'active', 'Resolve or flee the active encounter first');
        if (test.objectiveRoute === 'combat') {
            assert(quest.terminalThreat?.resolved === true, 'Combat route requires the linked threat to be defeated');
        }

        quest.objectiveResolution = {
            route: test.objectiveRoute,
            evidence: test.completionEvidence.trim()
        };
        result.objectiveResolution = quest.objectiveResolution;

        const cargoDelivery = quest.structureV2?.family === 'retrieve_item' && quest.requiresDelivery !== false;
        if (cargoDelivery || quest.structureV2?.family === 'rescue_person') {
            state.leads ||= {};
            const returnLeadId = `quest-return-${quest.id}`;
            const cargoName = cargoDelivery
                ? quest.discoveries?.find(item => item.id === quest.turnIn?.discoveryId)?.name
                : null;
            if (cargoDelivery) assert(cargoName, 'Retrieval quest has no locked turn-in cargo');

            state.leads[returnLeadId] ||= {
                id: returnLeadId,
                kind: 'quest_return',
                label: cargoDelivery ? `Deliver ${cargoName}` : `Bring ${quest.facts.person} to safety`,
                claim: cargoDelivery
                    ? `Bring ${cargoName} to ${quest.turnIn.recipient}.`
                    : `${quest.facts.person} must reach the origin settlement safely.`,
                targetType: 'place',
                targetId: quest.turnIn.locationId,
                status: 'known'
            };

            if (cargoDelivery) quest.deliveryReady = false;
            saveQuestToJournal(state, quest);
            return result;
        }

        const completion = resolveQuestAction({
            state,
            questId: quest.id,
            action: 'complete',
            objectiveCompleted: true,
            completionEvidence: quest.objectiveResolution.evidence
        });
        return {
            ...result,
            state: completion.state,
            quest: completion.quest,
            questCompletion: {
                questId: quest.id,
                title: completion.quest.title,
                rank: completion.quest.rank || null,
                contractType: completion.quest.contractType || null,
                isMsq: completion.quest.isMsq === true,
                rewards: completion.rewards,
                levelUps: completion.levelUps || []
            }
        };

    }

    // action === 'complete'
    const manualSolve = test.manualSolve === true;

    /*
     * Explicit player recovery for fiction/mechanics desynchronization.
     * Never manufacture a combat victory, regional climax or site clear.
     * Use the ordinary completion transaction for all actual rewards.
     */
    if (manualSolve) {
        assert(
            quest.isMsq !== true &&
            !quest.instanceId &&
            quest.contractType !== 'site' &&
            quest.gates === 1 &&
            quest.currentGate?.trigger === 'discovery' &&
            ['retrieve_item', 'rescue_person'].includes(quest.structureV2?.family),
            'Solve Quest is restricted to single-objective non-combat sidequests'
        );
        assert(
            !state.currentJourney &&
            !state.activeInstanceId &&
            !hasLiveEncounter(state) &&
            quest.seed?.zone === state.zone,
            'Resolve travel or combat and return to the quest region first'
        );

        const discovery = quest.discoveries?.find(
            item => item.id === quest.currentGate.requiredDiscoveryId
        );
        assert(discovery, 'The quest has no recorded objective');

        discovery.state = 'acquired';
        quest.objectiveResolution ||= {
            route: 'other',
            evidence: 'Player confirmed the objective was resolved in fiction.'
        };
        quest.completedGates ||= [];
        if (!quest.completedGates.some(gate => gate.step === quest.currentGate.step)) {
            quest.completedGates.push({
                ...quest.currentGate,
                completionEvidence: 'Player confirmed resolution in fiction.'
            });
        }
        quest.manuallySolved = true;
    }

    assert(manualSolve || test.objectiveCompleted === true, 'Quest completion requires objectiveCompleted: true');
    assert(
        manualSolve ||
        (typeof test.completionEvidence === 'string' && test.completionEvidence.trim().length > 0),
        'Quest completion requires completionEvidence'
    );

    assert(state.encounter?.status !== 'active', 'Cannot complete a quest during an active encounter');
    assert(
        quest.objectiveResolution && typeof quest.objectiveResolution.evidence === 'string',
        'Secure the quest objective before turning it in'
    );
    assert(quest.currentGate.step === quest.gates, 'Quest cannot complete before its final gate');
    if (quest.structureV2?.family === 'retrieve_item' && quest.requiresDelivery !== false) {
        assert(
            manualSolve ||
            test.fromPendingFlush === true ||
            (quest.deliveryReady === true && state.currentLocationId === quest.turnIn?.locationId && !state.currentJourney),
            'Return to the locked recipient with the quest cargo before completion'
        );
    }

    const { payout, salvage } = quest;
    assert(
        payout && Number.isInteger(payout.xp) && Number.isInteger(payout.silver) && Number.isInteger(payout.repSteps),
        'Quest payout is invalid'
    );

    if (quest.structureV2?.family === 'retrieve_item' && quest.requiresDelivery !== false) {
        const cargo = quest.discoveries?.find(item => item.id === quest.turnIn?.discoveryId);
        assert(cargo?.kind === 'quest_item' && cargo.state === 'acquired', 'The required quest cargo has not been recovered');
        cargo.state = 'delivered';
        quest.deliveryReady = false;
    }

    if (quest.structureV2?.family === 'rescue_person' && !manualSolve) {
        assert(
            state.currentLocationId === quest.originLocationId && !state.currentJourney,
            'Bring the missing person to the origin settlement safely'
        );
    }

    quest.status = 'complete';
    quest.completionEvidence = manualSolve
        ? 'Player confirmed the contract was already resolved in fiction.'
        : test.completionEvidence.trim();

    saveQuestToJournal(state, quest);
    finalizeQuestClosure(true);

    /*
     * Contract XP privileges apply once to the complete payout of any
     * completed contract, including Main Story chapters. The locked
     * payout remains the base; earned privileges are read at payment.
     */
    const contractXpQuote = achievementXpQuote(
        state.crew,
        payout.xp,
        'contract'
    );

    result.rewards.xp = contractXpQuote.totalXp;
    result.rewards.xpBonus = contractXpQuote.bonusXp > 0
        ? {
            baseXp: contractXpQuote.baseXp,
            bonusPct: contractXpQuote.bonusPct,
            bonusXp: contractXpQuote.bonusXp
        }
        : null;
    result.rewards.silver = payout.silver;
    result.rewards.repSteps = payout.repSteps;
    quest.completedPayout = {
        xp: result.rewards.xp,
        xpBonus: result.rewards.xpBonus,
        silver: result.rewards.silver,
        repSteps: result.rewards.repSteps
    };

    if (salvage && typeof salvage === 'object') {
        assert(
            salvage.kind === 'matrix' && salvage.matrix,
            'Quest salvage must be a locked Aether Matrix'
        );

        const granted = addAetherMatrix(
            state.inventory,
            salvage.matrix
        );

        const rarityInfo = LOOT_RARITY_INFO[granted.rarity];

        result.rewards.loot.push({
            kind: 'matrix',
            name: matrixDisplayName(granted, true),
            rarity: rarityInfo.label,
            rarityColor: rarityInfo.color,
            matrix: granted,
            acquiredFrom: 'quest',
            acquiredAtQuest: quest.id
        });
    }

    const town = test.town || quest.town;
    if (town) {
        state.reputation ||= {};
        state.reputation[town] ||= { tier: 'Unknown', steps: 0 };

        applyReputationSteps(
            state.reputation[town],
            payout.repSteps,
            town
        );
    }

    result.levelUps = applyXp(state.crew, contractXpQuote.totalXp);
    state.crew.purse += payout.silver;
    return result;
}

function scaleHpForMaxChange(currentHp, oldMax, newMax) {
    if (currentHp <= 0) return 0;

    if (oldMax <= 0 || currentHp >= oldMax) {
        return newMax;
    }

    if (oldMax === newMax) {
        return Math.min(newMax, currentHp);
    }

    return Math.max(
        1,
        Math.min(
            newMax,
            Math.round((currentHp * newMax) / oldMax)
        )
    );
}

/*
 * Synchronize equipment changes once per complete transaction.
 *
 * Several sales, commissions or refits may affect the same
 * protagonist in one exchange. Repeatedly scaling HP after each
 * intermediate operation would introduce unnecessary rounding
 * and allow the order of selections to affect the outcome.
 *
 * The original derived maxima and the completed equipment set
 * are the only two health references that matter.
 */
function synchronizeEquipmentStats(crew, beforeStats) {
    const afterStats = derived(crew);

    crew.qtik.hp = scaleHpForMaxChange(
        crew.qtik.hp,
        beforeStats.qtikMaxHp,
        afterStats.qtikMaxHp
    );

    crew.tansy.hp = scaleHpForMaxChange(
        crew.tansy.hp,
        beforeStats.tansyMaxHp,
        afterStats.tansyMaxHp
    );

    crew.qtik.maxHp = afterStats.qtikMaxHp;
    crew.qtik.def = afterStats.def;
    crew.qtik.regen = afterStats.regen;
    crew.tansy.maxHp = afterStats.tansyMaxHp;

    return afterStats;
}

/*
 * Public inventory equipment operation.
 * Preserve its existing detached-state contract and result shape.
 */
function equipBagItem(
    stateInput,
    itemIndex,
    requestedSlot = null
) {
    assert(
        stateInput && typeof stateInput === 'object',
        'Gear equip requires state'
    );

    const state = clone(stateInput);
    const beforeStats = derived(state.crew);

    const exchange = equipReserveItemInPlace(
        state,
        itemIndex,
        requestedSlot
    );

    const afterStats = synchronizeEquipmentStats(
        state.crew,
        beforeStats
    );

    return {
        ok: true,
        equipped: exchange.equipped,
        replaced: exchange.replaced,
        derivedBefore: beforeStats,
        derivedAfter: afterStats,
        state
    };
}

/*
 * Shared physical exchange for ordinary inventory operations
 * and Blacksmith commissions delivered directly into a worn slot.
 *
 * The caller owns the detached transaction and handles aggregate
 * current-HP adjustment after all equipment changes are complete.
 * Displaced equipment returns to the bag with its identity intact.
 */
function equipReserveItemInPlace(
    state,
    itemIndex,
    requestedSlot = null
) {
    // Spotted encounters still allow preparation.
    assert(
        state.encounter?.status !== 'active',
        'Equipment cannot be changed during active combat.'
    );

    assert(
        state.crew && state.inventory && Array.isArray(state.inventory.bagReserves),
        'Gear equip requires crew and inventory.bagReserves'
    );
    int(itemIndex, 'itemIndex');
    assert(itemIndex < state.inventory.bagReserves.length, `No bag item at index ${itemIndex}`);

    const item = state.inventory.bagReserves[itemIndex];
    assert(item?.owner && ['tansy', 'qtik'].includes(item.owner), 'Item is not equippable by the crew');
    assert(!item.classRestricted, 'Class-restricted item cannot be equipped');
    assert(typeof item.slot === 'string', 'Gear item has no equipment slot');
    assert(Number.isInteger(item.rawStat) && item.rawStat > 0, 'Gear item needs a positive rawStat');

    const ownerSlots = item.owner === 'tansy' ? TANSY_SLOTS : QTIK_SLOTS;
    assert(ownerSlots.includes(item.slot), `Invalid ${item.owner} equipment slot: ${item.slot}`);

    const isRing = item.slot === 'ring1' || item.slot === 'ring2';
    let targetSlot = item.slot;
    if (isRing) {
        if (requestedSlot !== null && requestedSlot !== undefined) {
            assert(
                requestedSlot === 'ring1' || requestedSlot === 'ring2',
                `Invalid ring target slot: ${requestedSlot}`
            );
            targetSlot = requestedSlot;
        } else {
            const otherRing = item.slot === 'ring1' ? 'ring2' : 'ring1';
            const currentOccupied = Number(state.crew.gear[item.owner]?.[item.slot]?.stat) > 0;
            const otherEmpty = !(Number(state.crew.gear[item.owner]?.[otherRing]?.stat) > 0);
            if (currentOccupied && otherEmpty) {
                targetSlot = otherRing;
            }
        }
    } else if (requestedSlot !== null && requestedSlot !== undefined) {
        assert(requestedSlot === item.slot, `Item cannot be equipped in ${requestedSlot}`);
    }

    if (item.trinket?.id) {
        const expectedSlot = item.owner === 'tansy' ? 'neck' : 'amulet';

        assert(targetSlot === expectedSlot, 'Invalid Keystone slot');
        assert(
            KEYSTONE_TRINKETS[item.owner].some(
                def => def.id === item.trinket.id
            ),
            'Invalid Keystone ability for this character'
        );
        assert(
            item.keystoneAllocationVersion === 1 &&
            item.allocation &&
            ['atk', 'def', 'hp', 'luk'].every(key =>
                Number.isInteger(item.allocation[key]) &&
                item.allocation[key] >= 0
            ),
            'Keystone requires a saved hybrid allocation'
        );
    } else {
        assert(
            targetSlot !== 'neck' && targetSlot !== 'amulet',
            'This slot requires a Keystone Trinket'
        );
        assert(
            item.allocation &&
            ['atk', 'def', 'hp', 'luk'].every(key =>
                Number.isInteger(item.allocation[key]) &&
                item.allocation[key] >= 0
            ),
            'Ordinary gear requires a valid saved allocation'
        );
    }

    const oldItem =
        state.crew.gear[item.owner][targetSlot] || null;

    const equippedItem = {
        ...item,
        slot: targetSlot,
        stat: item.rawStat,
        allocation: item.allocation
            ? clone(item.allocation)
            : gearBonus(item.owner, targetSlot, item),
        bound: true,
        classRestricted: false,
        tradeStreamEligible: false
    };

    // Remove the selected reserve item before pushing any replaced gear.
    state.inventory.bagReserves.splice(itemIndex, 1);

    if (oldItem && Number(oldItem.stat) > 0) {
        const { stat: _wornStat, ...reserveBase } = oldItem;
        state.inventory.bagReserves.push({
            ...reserveBase,
            name: oldItem.name || 'Replaced gear',
            owner: item.owner,
            slot: targetSlot,
            rawStat: oldItem.stat,
            bound: Boolean(oldItem.bound),
            classRestricted: false,
            tradeStreamEligible: false,
            sellValue: oldItem.sellValue ?? 2 * oldItem.stat,
            allocation: clone(oldItem.allocation),
            bonus: (() => {
                const a = gearBonus(item.owner, targetSlot, oldItem);
                return {
                    crewAtk: a.atk,
                    frontlineDef: a.def,
                    crewLuk: a.luk,
                    tansyMaxHp: item.owner === 'tansy' ? a.hp : 0,
                    qtikMaxHp: item.owner === 'qtik' ? a.hp : 0,
                    allocation: clone(a)
                };
            })()
        });
    }

    state.crew.gear[item.owner][targetSlot] = equippedItem;

    return {
        equipped: equippedItem,
        replaced: oldItem
    };
}

function resolveTradeAction(test) {
    assert(test.state && typeof test.state === 'object', 'trade action requires state');
    const state = clone(test.state);

    const settlement = freeZoneSettlement(state);
    assert(
        settlement,
        'Aether-Net is available only at a free settlement'
    );

    state.crew ||= {};
    state.crew.purse = Number(state.crew.purse || 0);
    state.inventory ||= {};
    state.inventory.bagReserves ||= [];
    state.inventory.activeTradeListings ||= [];
    state.inventory.tradeHistory ||= [];

    assert(Array.isArray(state.inventory.bagReserves), 'inventory.bagReserves must be an array');
    assert(Array.isArray(state.inventory.activeTradeListings), 'inventory.activeTradeListings must be an array');
    assert(
        ['list', 'withdraw', 'settle', 'settle_all'].includes(test.action),
        `Unsupported trade action: ${test.action}`
    );

    const result = { ok: true, action: test.action, silverGained: 0, item: null, state };

    if (test.action === 'list') {
        int(test.itemIndex, 'itemIndex', 0);

        /*
         * Capacity is a permanent System privilege. It is distinct
         * from the number of successful sales required by any
         * individual achievement.
         */
        const listingCapacity = tradeListingCapacity(
            state.crew
        );

        assert(
            state.inventory.activeTradeListings.length <
                listingCapacity,
            `Aether-Net already has ${listingCapacity} active listings`
        );

        assert(
            test.itemIndex < state.inventory.bagReserves.length,
            `No bag item at index ${test.itemIndex}`
        );

        const item = state.inventory.bagReserves[test.itemIndex];
        assert(
            item &&
            item.classRestricted === true &&
            item.bound !== true &&
            item.tradeStreamEligible !== false,
            'Only unbound off-class gear and skill tomes may be listed on Aether-Net'
        );

        const tradeStat = Number(item.tradeStat || item.rawStat);
        assert(Number.isInteger(tradeStat) && tradeStat > 0, 'Listed item needs a positive trade value');

        const tradeRoll = roll(state, 6);
        const rarity = String(item.rarity || 'Common').toLowerCase();
        const tierIdx = rarity === 'common' ? 0 : rarity === 'uncommon' ? 1 : 2;
        const rollTable = {
            2: ['standard_market', [4, 5, 8]],
            3: ['standard_market', [5, 6, 10]],
            4: ['guild_bulk_buyer', [6, 8, 12]],
            5: ['bidding_war', [7, 9, 16]],
            6: ['whale_collector_buyout', [8, 11, 22]]
        };

        const saleStatus = tradeRoll === 1 ? 'unsold' : 'sold';
        const marketResult = tradeRoll === 1 ? 'lowball_trolls' : rollTable[tradeRoll][0];
        const multiplier = tradeRoll === 1 ? 0 : rollTable[tradeRoll][1][tierIdx];
        const listingId = test.listingId || `listing-${Date.now()}-${state.inventory.activeTradeListings.length + 1}`;

        // Market outcome is locked at listing time; settlement reveals it later without rerolling.
        const lockedListing = {
            ...item,
            listingId,
            listedAt: test.listedAt || null,
            lockedSale: {
                status: saleStatus,
                result: marketResult,
                tradeRoll,
                tradeStat,
                multiplier,
                proceeds: saleStatus === 'sold' ? tradeStat * multiplier : 0,
                revealed: false
            }
        };

        state.inventory.bagReserves.splice(test.itemIndex, 1);
        state.inventory.activeTradeListings.push(lockedListing);
        result.item = { ...clone(item), listingId, locked: true };
        result.activeCount = state.inventory.activeTradeListings.length;
        result.status = 'listed';
        return result;
    }

    if (test.action === 'withdraw') {
        int(test.listingIndex, 'listingIndex', 0);
        assert(test.listingIndex < state.inventory.activeTradeListings.length, `No active listing at index ${test.listingIndex}`);

        const [listing] = state.inventory.activeTradeListings.splice(test.listingIndex, 1);
        delete listing.lockedSale;
        delete listing.listingId;
        delete listing.listedAt;
        state.inventory.bagReserves.push(listing);

        result.status = 'withdrawn';
        result.returnedToBag = true;
        result.item = listing;
        result.activeCount = state.inventory.activeTradeListings.length;
        return result;
    }

    function settleListing(listing) {
        assert(listing && listing.bound !== true, 'Bound gear cannot be settled through Aether-Net');
        assert(
            listing.lockedSale && ['sold', 'unsold'].includes(listing.lockedSale.status),
            'Listing has no locked sale result'
        );

        const lockedSale = listing.lockedSale;
        assert(lockedSale.revealed !== true, 'Aether-Net listing has already been settled');
        lockedSale.revealed = true;

        if (lockedSale.status === 'unsold') {
            delete listing.lockedSale;
            delete listing.listingId;
            delete listing.listedAt;
            state.inventory.bagReserves.push(listing);
            return {
                status: 'unsold',
                marketResult: lockedSale.result,
                silverGained: 0,
                returnedToBag: true,
                item: clone(listing)
            };
        }

        const baseProceeds = Number(lockedSale.proceeds);
        assert(
            Number.isInteger(baseProceeds) && baseProceeds >= 0,
            'Locked Aether-Net proceeds are invalid'
        );

        /*
         * Bidding War proceeds are improved by the earned privilege
         * once, at settlement. The listing's locked market outcome and
         * base proceeds are never rewritten.
         */
        const bonusPct = lockedSale.result === 'bidding_war'
            ? achievementPrivileges(state.crew).biddingWarPct
            : 0;

        const proceeds = amountWithPercentageBonus(
            baseProceeds,
            bonusPct
        );

        state.crew.purse += proceeds;

        state.inventory.tradeHistory.push({
            name: listing.name || 'Unnamed item',
            rarity: listing.rarity || 'Common',
            rarityColor: listing.rarityColor || '#ffffff',
            rawStat: listing.rawStat ?? null,
            marketResult: lockedSale.result,
            proceeds,
            zone: state.zone
        });
        state.inventory.tradeHistory = state.inventory.tradeHistory.slice(-25);

        return {
            status: 'sold',
            marketResult: lockedSale.result,
            multiplier: lockedSale.multiplier,
            silverGained: proceeds,
            returnedToBag: false,
            item: clone(listing)
        };
    }

    if (test.action === 'settle_all') {
        assert(state.inventory.activeTradeListings.length > 0, 'No active Aether-Net listings to settle');
        const settlements = state.inventory.activeTradeListings.splice(0).map(settleListing);
        const soldCount = settlements.filter(entry => entry.status === 'sold').length;

        result.settlements = settlements;
        result.silverGained = settlements.reduce((sum, entry) => sum + entry.silverGained, 0);
        result.soldCount = soldCount;
        result.unsoldCount = settlements.length - soldCount;
        result.status = soldCount > 0 ? 'sold' : 'unsold';
        return result;
    }

    int(test.listingIndex, 'listingIndex', 0);
    assert(test.listingIndex < state.inventory.activeTradeListings.length, `No active listing at index ${test.listingIndex}`);

    const [listing] = state.inventory.activeTradeListings.splice(test.listingIndex, 1);
    const settled = settleListing(listing);

    return Object.assign(result, {
        item: settled.item,
        status: settled.status,
        silverGained: settled.silverGained,
        multiplier: settled.multiplier,
        marketResult: settled.marketResult,
        returnedToBag: settled.returnedToBag,
        settlements: [settled]
    });
}

/*
 * ================================================================
 * BLACKSMITH — AUTHORITATIVE QUOTATIONS AND TRANSACTIONS
 * ================================================================
 *
 * Adventuring supplies exceptional materials.
 * Civilization supplies expertise.
 * Silver pays for the labor.
 *
 * A quotation and a commit execute the same transaction planner.
 * A quotation discards its detached working state. A commit returns
 * that state to the ordinary serialized persistence boundary.
 *
 * Never trust UI-provided equipment objects, allocations, prices,
 * discounts, reclamation values, material availability or history.
 *
 * Native basket shape:
 *
 * {
 *     work: [
 *         {
 *             service: 'commission',
 *             owner: 'tansy',
 *             slot: 'weapon',
 *             material: { rarity: 'rare', rawStat: 5 },
 *             finishId: 'standard',
 *             delivery: 'equip'
 *         },
 *         {
 *             service: 'refit',
 *             equipmentId: 'equipment-7',
 *             material: { rarity: 'epic', rawStat: 7 },
 *             finishId: 'standard'
 *         }
 *     ],
 *     sell: [
 *         { location: 'bag', index: 0 },
 *         { location: 'worn', owner: 'qtik', slot: 'ring1' }
 *     ],
 *     sellMatrices: [
 *         { rarity: 'uncommon', rawStat: 3, quantity: 2 }
 *     ],
 *     allowKeystoneSales: false
 * }
 *
 * A Keystone commission additionally supplies abilityId.
 * A refit always preserves its existing ability.
 *
 * The legacy Common stock purchasing route has been retired; every
 * manufactured item flows through these work orders.
 */

/*
 * Resolve a specific physical item without relying on a mutable
 * bag index. Worn rings carry their actual equipped finger.
 */
function findBlacksmithEquipment(state, equipmentId) {
    assert(
        typeof equipmentId === 'string' &&
        /^equipment-[1-9]\d*$/.test(equipmentId),
        'Select an owned item to refit'
    );

    const matches = [];

    for (const [owner, slots] of [
        ['tansy', TANSY_SLOTS],
        ['qtik', QTIK_SLOTS]
    ]) {
        for (const slot of slots) {
            const item = state.crew.gear[owner]?.[slot];

            if (item?.equipmentId === equipmentId) {
                matches.push({
                    location: 'worn',
                    owner,
                    slot,
                    item
                });
            }
        }
    }

    state.inventory.bagReserves.forEach((item, index) => {
        if (item?.equipmentId === equipmentId) {
            matches.push({
                location: 'bag',
                index,
                owner: item.owner,
                slot: item.slot,
                item
            });
        }
    });

    assert(
        matches.length === 1 &&
        isCrewEquipment(matches[0].item),
        'The selected equipment is no longer uniquely owned'
    );

    return matches[0];
}

/*
 * Display labels are created by the regional stock naming system.
 * The owner and mechanical allocation are independent of appearance.
 *
 * Refits never consult this function: they retain the original name.
 */
function blacksmithCommissionName(state, quote) {
    const ownerName = quote.owner === 'qtik'
        ? "Q'tik"
        : 'Tansy';

    if (quote.isKeystone) {
        const key = gearCosmeticStockKey(
            quote.owner,
            quote.slot,
            quote.trinket.id
        );

        return cosmeticStockName(
            state,
            key,
            quote.trinket.name,
            state.zone
        );
    }

    const slotNames = {
        weapon: 'Focus',
        gloves: 'Bracers',
        chest: 'Chest',
        trousers: 'Trousers',
        headgear: 'Headgear',
        boots: 'Boots',
        ring1: 'Ring 1',
        ring2: 'Ring 2',
        wristCuffs: 'Wrist Cuffs'
    };

    const fallback = [
        ownerName,
        ZONE_LOOT_MATERIALS[state.zone],
        slotNames[quote.slot] || quote.slot
    ].join(' ');

    return cosmeticStockName(
        state,
        gearCosmeticStockKey(
            quote.owner,
            quote.slot,
            null
        ),
        fallback,
        state.zone
    );
}

/*
 * These are the mechanical properties replaced by a refit.
 * Original identity, appearance and acquisition provenance are
 * deliberately excluded from this block.
 */
function blacksmithMechanicalFields(quote) {
    return {
        owner: quote.owner,
        slot: quote.slot,
        variant: null,

        rarity: quote.rarity,
        rarityColor: quote.rarityColor,

        rawStat: quote.rawStat,
        allocation: clone(quote.allocation),
        bonus: clone(quote.bonus),

        finishId: quote.finishId,
        qualityRoll: quote.qualityRoll,

        sellValue: quote.sellValue,

        bound: true,
        classRestricted: false,
        tradeStreamEligible: false,

        ...(quote.isKeystone
            ? {
                keystoneAllocationVersion: 1,
                trinket: clone(quote.trinket)
            }
            : {})
    };
}

/*
 * Manufacture a genuinely new, individually identified item.
 * Equipment identity is allocated only on detached working state.
 */
function manufactureBlacksmithEquipment(
    state,
    settlement,
    quote
) {
    const item = {
        name: blacksmithCommissionName(state, quote),

        ...blacksmithMechanicalFields(quote),

        acquiredFrom: 'blacksmith',
        cost: quote.pricing.cost
    };

    establishEquipmentIdentity(
        state.inventory,
        item,
        equipmentCommissionProvenance(
            state,
            settlement
        )
    );

    return item;
}

/*
 * Replace the mechanically active material of an existing item.
 * There is no old-Matrix recovery and no ability reforging.
 *
 * Preserve original purchase cost as historical provenance.
 * Future resale always follows the new raw stat.
 */
function refitBlacksmithEquipment(
    state,
    target,
    quote
) {
    const item = target.item;
    const originalId = item.equipmentId;
    const originalName = item.name;
    const originalAbility = item.trinket?.id || null;

    const worn = target.location === 'worn';

    Object.assign(
        item,
        blacksmithMechanicalFields(quote)
    );

    if (worn) {
        item.stat = quote.rawStat;
    } else {
        delete item.stat;
    }

    recordEquipmentRefit(
        item,
        state.world?.zones?.[state.zone]?.originRegionZone || state.zone
    );

    assert(
        item.equipmentId === originalId &&
        item.name === originalName &&
        (item.trinket?.id || null) === originalAbility,
        'Refitting changed permanent equipment identity'
    );

    return item;
}

/*
 * Validate a selected equipment sale against pre-transaction
 * ownership. Stable identity may supplement the bag index but
 * never substitutes for the ordinary inventory revision guard.
 */
function resolveBlacksmithEquipmentSale(
    state,
    choice,
    allowKeystoneSales
) {
    assert(
        choice &&
        ['worn', 'bag'].includes(choice.location),
        'Select an equipped or reserve item to sell'
    );

    let item;
    let key;
    let location;

    if (choice.location === 'worn') {
        const slots = choice.owner === 'tansy'
            ? TANSY_SLOTS
            : choice.owner === 'qtik'
                ? QTIK_SLOTS
                : null;

        assert(
            slots?.includes(choice.slot),
            'Invalid equipped-item sale selection'
        );

        item = state.crew.gear[choice.owner]?.[choice.slot];

        key = `worn:${choice.owner}:${choice.slot}`;

        location = {
            location: 'worn',
            owner: choice.owner,
            slot: choice.slot
        };
    } else {
        int(
            choice.index,
            'Blacksmith reserve sale index'
        );

        assert(
            choice.index < state.inventory.bagReserves.length,
            'Selected reserve item is no longer available'
        );

        item = state.inventory.bagReserves[choice.index];
        key = `bag:${choice.index}`;

        location = {
            location: 'bag',
            index: choice.index
        };
    }

    assert(
        item &&
        Number.isSafeInteger(item.stat ?? item.rawStat) &&
        (item.stat ?? item.rawStat) > 0,
        `Selected equipment is unavailable: ${key}`
    );

    if (choice.equipmentId != null) {
        assert(
            item.equipmentId === choice.equipmentId,
            'The selected equipment changed. Reopen the Blacksmith.'
        );
    }

    const isKeystone = Boolean(item.trinket?.id);

    assert(
        !isKeystone || allowKeystoneSales === true,
        'Keystone Trinkets are protected. Explicitly enable Keystone sales before selling one.'
    );

    return {
        key,
        ...location,

        equipmentId: item.equipmentId || null,
        name: item.name || 'Unnamed gear',

        item: clone(item),
        isKeystone,

        proceeds: equipmentResaleValue(item)
    };
}

/*
 * Build a native work-order quotation from real owned equipment
 * and the actual stored Matrix collection.
 *
 * Refits identify their target exclusively by equipment ID.
 * The caller cannot provide an alternative owner, item identity
 * or fabricated source allocation.
 */
function resolveBlacksmithWorkOrder(
    state,
    order,
    pricingContext
) {
    assert(
        order &&
        typeof order === 'object' &&
        !Array.isArray(order) &&
        ['commission', 'refit'].includes(order.service),
        'Invalid Blacksmith work order'
    );

    const isRefit = order.service === 'refit';

    const target = isRefit
        ? findBlacksmithEquipment(
            state,
            order.equipmentId
        )
        : null;

    if (isRefit) {
        assert(
            order.owner == null ||
            order.owner === target.owner,
            'Refitting cannot change the recipient'
        );

        assert(
            order.slot == null ||
            order.slot === target.slot,
            'Refitting cannot move an item to another slot'
        );

        assert(
            order.delivery == null ||
            order.delivery === target.location,
            'Refitting must preserve the current equipment location'
        );
    } else {
        assert(
            order.equipmentId == null,
            'New commissions cannot reuse an existing equipment ID'
        );
    }

    const owner = target?.owner ?? order.owner;
    const slot = target?.slot ?? order.slot;

    const delivery = isRefit
        ? target.location
        : order.delivery ?? 'bag';

    assert(
        isRefit ||
        ['bag', 'equip'].includes(delivery),
        'Commission delivery must be Equip or Bag'
    );

    const quote = blacksmithEquipmentQuote(
        state,
        {
            owner,
            slot,
            material: order.material,
            finishId: order.finishId ?? 'standard',
            abilityId: order.abilityId ?? null,
            existingItem: target?.item || null
        },
        pricingContext
    );

    assert(
        !quote.unchanged,
        'This refit would leave the equipment mechanically unchanged'
    );

    const original = target
        ? clone(target.item)
        : null;

    return {
        ...quote,

        name: original?.name ||
            blacksmithCommissionName(state, quote),

        delivery,

        equipmentId: original?.equipmentId || null,
        original,

        cost: quote.pricing.cost
    };
}

/*
 * Prepare a complete exchange on detached working state.
 *
 * Validation is performed against the original inventory before
 * any sale, refit or equipment displacement changes bag indices.
 *
 * Sale proceeds may pay for labor in the same exchange.
 * A selected material cannot simultaneously be sold and consumed.
 */
function planBlacksmithExchange(test) {
    assert(
        test.state &&
        typeof test.state === 'object',
        'Blacksmith exchange requires saved state'
    );

    const state = clone(test.state);

    const settlement = freeZoneSettlement(state);

    assert(
        settlement,
        'Visit a free settlement to use the Blacksmith'
    );

    assert(
        test.zone == null ||
        test.zone === state.zone,
        'The selected Blacksmith belongs to another region'
    );

    ensureEquipmentInventory(state);

    const basket = test.basket;

    assert(
        basket &&
        typeof basket === 'object' &&
        !Array.isArray(basket),
        'Choose a Blacksmith service'
    );

    if (basket.settlementId != null) {
        assert(
            basket.settlementId === settlement.id,
            'The selected Blacksmith is no longer available here'
        );
    }

    if (basket.zone != null) {
        assert(
            basket.zone === state.zone,
            'The Blacksmith basket belongs to another region'
        );
    }

    const workOrders = basket.work ?? [];
    const requestedSales = basket.sell ?? [];
    const requestedMatrices = basket.sellMatrices ?? [];

    assert(
        Array.isArray(workOrders) &&
        Array.isArray(requestedSales) &&
        Array.isArray(requestedMatrices),
        'Invalid Blacksmith basket'
    );

    assert(
        workOrders.length +
        requestedSales.length +
        requestedMatrices.length > 0,
        'Select at least one commission, refit or sale'
    );

    const allowKeystoneSales =
        basket.allowKeystoneSales === true;

    const privileges = achievementPrivileges(state.crew);

    const reputation = settlementRepDiscount(
        state,
        settlement
    );

    const pricingContext = {
        privileges,
        reputationPct: reputation.smithPct
    };

    const beforeStats = derived(state.crew);

    const purseBefore = int(
        state.crew.purse,
        'Blacksmith purse'
    );

    assert(
        Number.isSafeInteger(purseBefore),
        'Blacksmith purse exceeds the safe integer range'
    );

    const seenSales = new Set();
    const soldEquipmentIds = new Set();

    const sales = requestedSales.map(choice => {
        const sale = resolveBlacksmithEquipmentSale(
            state,
            choice,
            allowKeystoneSales
        );

        assert(
            !seenSales.has(sale.key),
            `Duplicate equipment sale: ${sale.key}`
        );

        seenSales.add(sale.key);

        if (sale.equipmentId) {
            assert(
                !soldEquipmentIds.has(sale.equipmentId),
                'The same equipment cannot be sold twice'
            );

            soldEquipmentIds.add(sale.equipmentId);
        }

        return sale;
    });

    const matrixSale = matrixResaleQuote(
        state.crew,
        requestedMatrices,
        privileges
    );

    const work = workOrders.map(order =>
        resolveBlacksmithWorkOrder(
            state,
            order,
            pricingContext
        )
    );

    const refitIds = new Set();
    const occupiedWorkSlots = new Set();
    const requiredMaterials = new Map();

    function reserveMaterial(
        rarity,
        rawStat,
        quantity,
        purpose
    ) {
        const key = matrixStackKey(
            rarity,
            rawStat
        );

        let entry = requiredMaterials.get(key);

        if (!entry) {
            entry = {
                key,
                rarity,
                rawStat,

                owned: matrixQuantity(
                    state.inventory,
                    rarity,
                    rawStat
                ),

                craftingQuantity: 0,
                sellingQuantity: 0,
                quantity: 0
            };

            requiredMaterials.set(key, entry);
        }

        entry.quantity += quantity;

        assert(
            Number.isSafeInteger(entry.quantity),
            'Selected Matrix quantity exceeds the safe integer range'
        );

        if (purpose === 'sell') {
            entry.sellingQuantity += quantity;
        } else {
            entry.craftingQuantity += quantity;
        }
    }

    for (const sale of matrixSale.lines) {
        reserveMaterial(
            sale.rarity,
            sale.rawStat,
            sale.quantity,
            'sell'
        );
    }

    for (const line of work) {
        if (line.service === 'refit') {
            assert(
                !refitIds.has(line.equipmentId),
                'The same equipment cannot be refitted twice in one exchange'
            );

            assert(
                !soldEquipmentIds.has(line.equipmentId),
                'The same equipment cannot be sold and refitted'
            );

            refitIds.add(line.equipmentId);
        }

        /*
         * A worn slot receives at most one manufacturing change.
         * Bag deliveries are independent physical possessions.
         */
        if (
            line.delivery === 'equip' ||
            line.delivery === 'worn'
        ) {
            const key = `${line.owner}:${line.slot}`;

            assert(
                !occupiedWorkSlots.has(key),
                `Choose only one equipped change for ${key}`
            );

            occupiedWorkSlots.add(key);
        }

        if (!line.material.suppliedBySmith) {
            reserveMaterial(
                line.material.rarity,
                line.material.rawStat,
                1,
                'craft'
            );
        }
    }

    const materialUsage = [
        ...requiredMaterials.values()
    ];

    const missingMaterials = materialUsage.filter(
        entry => entry.quantity > entry.owned
    );

    const equipmentProceeds = sales.reduce(
        (total, sale) => total + sale.proceeds,
        0
    );

    const proceeds =
        equipmentProceeds + matrixSale.proceeds;

    const cost = work.reduce(
        (total, line) => total + line.cost,
        0
    );

    assert(
        Number.isSafeInteger(equipmentProceeds) &&
        Number.isSafeInteger(proceeds) &&
        Number.isSafeInteger(cost) &&
        Number.isSafeInteger(purseBefore + proceeds),
        'Blacksmith exchange exceeds the safe silver range'
    );

    const purseAfter =
        purseBefore + proceeds - cost;

    assert(
        Number.isSafeInteger(purseAfter),
        'Blacksmith purse calculation is invalid'
    );

    const affordable = purseAfter >= 0;
    const materialsAvailable = missingMaterials.length === 0;

    /*
     * A quotation may describe an unaffordable commission.
     * The player can inspect its real result before choosing
     * whether to sell additional possessions or save for later.
     */
    const quote = {
        settlementId: settlement.id,
        settlementName: settlement.label,
        zone: state.zone,

        work: clone(work),

        sell: clone(sales),
        sellMatrices: clone(matrixSale.lines),

        allowKeystoneSales,

        equipmentProceeds,
        matrixSale,

        proceeds,
        cost,

        purseBefore,
        purseAfter,
        shortfall: Math.max(0, -purseAfter),

        materialUsage,
        missingMaterials,

        affordable,
        materialsAvailable,
        canCommit: affordable && materialsAvailable,

        derivedBefore: beforeStats,
        derivedAfter: null,

        reputationDiscountPct: reputation.smithPct
    };

    if (!materialsAvailable) {
        return {
            quote,
            state: null,
            receipt: null
        };
    }

    /*
     * Physical ownership changes begin only after all selections
     * have been validated against the same original inventory.
     */
    for (const entry of materialUsage) {
        consumeAetherMatrix(
            state.inventory,
            entry.rarity,
            entry.rawStat,
            entry.quantity
        );
    }

    for (const sale of sales.filter(
        entry => entry.location === 'worn'
    )) {
        delete state.crew.gear[sale.owner][sale.slot];
    }

    const reserveSales = sales
        .filter(entry => entry.location === 'bag')
        .sort((first, second) =>
            second.index - first.index
        );

    for (const sale of reserveSales) {
        state.inventory.bagReserves.splice(
            sale.index,
            1
        );
    }

    const bought = [];
    const refitted = [];
    const displaced = [];
    const completedWork = [];

    for (const line of work) {
        let item;

        if (line.service === 'refit') {
            /*
             * Re-locate by permanent identity after all sales
             * and any preceding equipment displacements.
             */
            const target = findBlacksmithEquipment(
                state,
                line.equipmentId
            );

            assert(
                target.location === line.delivery,
                'Refit target changed location during the exchange'
            );

            item = refitBlacksmithEquipment(
                state,
                target,
                line
            );

            refitted.push({
                equipmentId: item.equipmentId,
                location: target.location,
                previous: clone(line.original),
                item: clone(item),
                cost: line.cost,
                creditApplied: line.pricing.creditApplied
            });
        } else {
            item = manufactureBlacksmithEquipment(
                state,
                settlement,
                line
            );

            state.inventory.bagReserves.push(item);

            if (line.delivery === 'equip') {
                const exchange = equipReserveItemInPlace(
                    state,
                    state.inventory.bagReserves.length - 1,
                    line.slot
                );

                item = exchange.equipped;

                if (
                    exchange.replaced &&
                    Number(
                        exchange.replaced.stat ??
                        exchange.replaced.rawStat ??
                        0
                    ) > 0
                ) {
                    displaced.push(
                        clone(exchange.replaced)
                    );
                }
            }

            bought.push(clone(item));
        }

        completedWork.push({
            service: line.service,
            owner: line.owner,
            slot: line.slot,
            delivery: line.delivery,

            equipmentId: item.equipmentId,
            name: item.name,

            rarity: item.rarity,
            rawStat: item.rawStat,

            finishId: line.finishId,
            finishLabel: line.finishLabel,
            abilityId: item.trinket?.id || null,

            material: clone(line.material),
            pricing: clone(line.pricing),

            cost: line.cost,
            allocation: clone(item.allocation)
        });
    }

    /*
     * A simulated quote may have a negative projected purse,
     * but an invalid purse is never installed in working state.
     */
    if (affordable) {
        state.crew.purse = purseAfter;
    }

    const afterStats = synchronizeEquipmentStats(
        state.crew,
        beforeStats
    );

    ensureEquipmentInventory(state);

    quote.derivedAfter = clone(afterStats);

    quote.healthAfter = {
        qtik: state.crew.qtik.hp,
        tansy: state.crew.tansy.hp
    };

    const sold = sales.map(sale => ({
        name: sale.name,
        equipmentId: sale.equipmentId,
        location: sale.location,
        owner: sale.item.owner || null,
        slot: sale.item.slot || null,
        rarity: sale.item.rarity || null,
        rawStat: sale.item.stat ?? sale.item.rawStat,
        proceeds: sale.proceeds
    }));

    const receipt = {
        settlementId: settlement.id,
        settlementName: settlement.label,
        zone: state.zone,

        work: completedWork,

        bought,
        refitted,
        displaced,
        sold,

        soldMatrices: clone(matrixSale.lines),
        matrixSale: clone(matrixSale),
        materialUsage: clone(materialUsage),

        equipmentProceeds,
        proceeds,
        cost,

        purseBefore,
        purseAfter,

        reputationDiscountPct: reputation.smithPct,

        derivedBefore: clone(beforeStats),
        derivedAfter: clone(afterStats),

        healthAfter: clone(quote.healthAfter)
    };

    return {
        quote,

        state: affordable
            ? state
            : null,

        receipt: affordable
            ? receipt
            : null
    };
}

/*
 * Read-only full basket preview.
 *
 * Never return working state through a quotation. This prevents
 * runStoredMechanic() from treating a preview as a saved action.
 */
function resolveVendorSelection(test) {
    const planned = planBlacksmithExchange(test);

    return {
        ok: true,
        action: 'quote',
        quote: planned.quote,

        // Transitional compatibility for existing basket readers.
        basket: planned.quote
    };
}

/*
 * Authoritative Blacksmith commit.
 *
 * The persistent inventory guard is checked by runStoredMechanic()
 * before resolution. The complete quotation is reconstructed here
 * using the current saved inventory, settlement and earned privileges.
 */
function resolveVendorTradeCommit(test) {
    const planned = planBlacksmithExchange(test);
    const quote = planned.quote;

    assert(
        quote.materialsAvailable,
        quote.missingMaterials.map(entry =>
            `${matrixDisplayName(entry)}: ` +
            `need ${entry.quantity}, own ${entry.owned}`
        ).join('; ') || 'Required Aether Matrices are unavailable'
    );

    assert(
        quote.affordable,
        `Blacksmith exchange would leave the crew ${quote.shortfall}s short`
    );

    assert(
        planned.state &&
        planned.receipt &&
        planned.state.crew.purse === quote.purseAfter,
        'Blacksmith transaction does not match its quotation'
    );

    return {
        ok: true,
        created: true,
        action: 'commit',
        receipt: planned.receipt,
        state: planned.state
    };
}

function settlementRepDiscount(state, settlement) {
    const tier = settlement
        ? (
            state?.reputation?.[settlement.reputationKey]?.tier ||
            'Unknown'
        )
        : 'Unknown';

    const knownOrBetter = [
        'Known',
        'Well Respected',
        'Renowned'
    ].includes(tier);

    const respectedOrBetter = [
        'Well Respected',
        'Renowned'
    ].includes(tier);

    return {
        tier,
        herbalistPct: knownOrBetter ? 10 : 0,
        smithPct: respectedOrBetter ? 10 : 0,
        innFlatOff: knownOrBetter ? 1 : 0
    };
}

/*
 * Read-only Blacksmith service discovery.
 *
 * The interface selects from actual owned equipment, available
 * materials and catalog abilities. It must not synthesize wearers,
 * ability IDs, material strengths or mechanical allocations.
 *
 * Dynamic finish availability is queried separately for the
 * selected owner, slot and raw stat; a finish may be unlocked
 * but redundant for a particular rounding outcome.
 */
function blacksmithServiceOptions(state) {
    assert(
        state &&
        typeof state === 'object',
        'Blacksmith services require saved state'
    );

    const settlement = freeZoneSettlement(state);

    assert(
        settlement,
        'Visit a free settlement to use the Blacksmith'
    );

    const privileges = achievementPrivileges(
        state.crew
    );

    const reputation = settlementRepDiscount(
        state,
        settlement
    );

    const materials = blacksmithMaterialOptions(
        state
    );

    const common = materials[0];

    const localPricing = blacksmithLaborQuote({
        crew: state.crew,
        rarity: 'common',
        rawStat: common.rawStat,
        finishId: 'standard',
        reputationPct: reputation.smithPct,
        privileges
    });

    const equipment = [];
    const merchandise = [];

    for (const [owner, slots] of [
        ['tansy', TANSY_SLOTS],
        ['qtik', QTIK_SLOTS]
    ]) {
        for (const slot of slots) {
            const item = state.crew.gear[owner]?.[slot];

            if (!isCrewEquipment(item)) {
                continue;
            }

            equipment.push({
                location: 'worn',
                owner,
                slot,

                equipmentId: item.equipmentId,
                item: clone(item),

                isKeystone: Boolean(item.trinket?.id),
                resaleValue: equipmentResaleValue(item),

                refittable: Boolean(
                    item.equipmentId &&
                    (
                        !['neck', 'amulet'].includes(slot) ||
                        item.trinket?.id
                    )
                )
            });
        }
    }

    state.inventory.bagReserves.forEach((item, index) => {
        if (
            !item ||
            !Number.isSafeInteger(
                item.stat ?? item.rawStat
            ) ||
            (item.stat ?? item.rawStat) < 1
        ) {
            return;
        }

        const wearable = isCrewEquipment(item);

        const entry = {
            location: 'bag',
            index,

            owner: item.owner || null,
            slot: item.slot || null,

            equipmentId: item.equipmentId || null,
            item: clone(item),

            isKeystone: Boolean(item.trinket?.id),
            resaleValue: equipmentResaleValue(item),

            refittable: Boolean(
                wearable &&
                item.equipmentId &&
                (
                    !['neck', 'amulet'].includes(item.slot) ||
                    item.trinket?.id
                )
            )
        };

        if (wearable) {
            equipment.push(entry);
        } else {
            merchandise.push(entry);
        }
    });

    return {
        ok: true,
        action: 'services',

        settlementId: settlement.id,
        settlementName: settlement.label,

        zone: state.zone,
        regionName: zoneDisplayName(state),
        equipmentLevel: zoneEquipmentLevel(state),

        purse: state.crew.purse,

        reputationTier: reputation.tier,
        reputationDiscountPct: reputation.smithPct,
        achievementDiscountPct:
            privileges.commissionDiscountPct,

        discountPct: localPricing.discountPct,
        matrixResalePct: privileges.matrixResalePct,

        materials,
        equipment,
        merchandise,

        recipients: [
            {
                owner: 'tansy',
                label: 'Tansy',
                slots: [...TANSY_SLOTS],
                keystoneSlot: 'neck',
                abilities: clone(KEYSTONE_TRINKETS.tansy)
            },
            {
                owner: 'qtik',
                label: "Q'tik",
                slots: [...QTIK_SLOTS],
                keystoneSlot: 'amulet',
                abilities: clone(KEYSTONE_TRINKETS.qtik)
            }
        ],

        unlockedFinishes: [
            'standard',
            ...privileges.finishes
        ]
    };
}

function resolveVendorAction(test) {
    /*
     * Blacksmith operations.
     *
     * Service discovery reads live inventory and earned privileges.
     * Quotations and transactions require the actual Blacksmith.
     */
    if (
        test.action === 'quote' ||
        test.action === 'stage'
    ) {
        return resolveVendorSelection(test);
    }

    if (test.action === 'commit') {
        return resolveVendorTradeCommit(test);
    }

    if (test.action === 'services') {
        return blacksmithServiceOptions(test.state);
    }

    throw new Error(
        `Unsupported vendor action: ${test.action}`
    );
}

function resolveCurrencyAction(test) {
    assert(test.state && typeof test.state === 'object', 'currency action requires state');
    const state = clone(test.state);
    state.crew ||= {};
    state.crew.purse = Number(state.crew.purse || 0);

    assert(Number.isInteger(state.crew.purse) && state.crew.purse >= 0, 'Crew purse must be a non-negative integer');
    assert(['spend', 'earn'].includes(test.action), `Unsupported currency action: ${test.action}`);
    assert(Number.isInteger(test.amount) && test.amount > 0, 'Currency amount must be a positive integer');

    if (test.stepId) {
        state.expenseSteps ||= {};
        const prior = state.expenseSteps[test.stepId];
        if (prior) {
            return {
                ...clone(prior),
                ok: true,
                created: false,
                state
            };
        }
    }

    const before = state.crew.purse;
    let appliedAmount = test.amount;

    if (test.action === 'spend') {
        if (test.clampToPurse === true) {
            appliedAmount = Math.min(before, test.amount);
        } else {
            assert(before >= test.amount, `Insufficient silver: need ${test.amount}s, have ${before}s`);
        }
        state.crew.purse -= appliedAmount;
    } else {
        state.crew.purse += appliedAmount;
    }

    const outcome = {
        ok: true,
        created: appliedAmount > 0,
        action: test.action,
        amount: appliedAmount,
        reason: test.reason || null,
        purseBefore: before,
        purseAfter: state.crew.purse
    };

    if (test.stepId) {
        state.expenseSteps[test.stepId] = clone(outcome);
    }

    return {
        ...outcome,
        state
    };
}

/*
 * Recurring settlement locals (innkeeper, blacksmith, contacts) are
 * pinned per settlement with a steady physical/identity `look` anchor so
 * names, gender, species, and characterization survive context slides.
 * Cast entries inject while the crew is in that settlement, and sleep at
 * 0 standing tokens once departed (searchable via on-demand recall).
 * Pinned names are burned from the name ledger.
 */
function resolveCastAction(test) {
    assert(test.state && typeof test.state === 'object', 'Cast action requires saved state');
    const action = test.action || 'set';
    assert(['set', 'remove'].includes(action), `Unsupported cast action: ${action}`);

    const state = clone(test.state);
    const settlements = state.world?.settlements || {};

    let settlement = null;
    if (typeof test.settlementId === 'string' && settlements[test.settlementId]) {
        settlement = settlements[test.settlementId];
    } else if (test.manual === true) {
        const curZoneRec = state.world?.zones?.[state.zone];
        settlement = curZoneRec?.primarySettlementId
            ? settlements[curZoneRec.primarySettlementId]
            : null;
    } else {
        settlement = Object.values(settlements).find(entry =>
            entry.locationId === state.currentLocationId &&
            entry.zone === state.zone
        ) || null;
    }

    assert(
        settlement,
        'Cast pinning requires a valid saved settlement'
    );

    const canonicalId = settlement.canonicalSettlementId || settlement.id;
    const mirrorSettlements = Object.values(settlements).filter(entry =>
        entry &&
        entry.id !== settlement.id &&
        (entry.canonicalSettlementId || entry.id) === canonicalId &&
        entry.zone >= settlement.zone
    );

    const recordManualCast = key => {
        if (test.manual !== true || !state.pendingBackgroundReply) return false;
        state.pendingBackgroundReply.manualCastKeys ||= [];
        if (state.pendingBackgroundReply.manualCastKeys.includes(key)) return false;
        state.pendingBackgroundReply.manualCastKeys.push(key);
        return true;
    };

    const rawName = test.npcName ?? test.name;
    assert(
        typeof rawName === 'string' &&
        rawName.trim().length >= 2,
        'Cast entry requires a character name'
    );

    const name = sanitizeChronicleText(rawName, 40);
    assert(name.length >= 2, 'Cast name is too short');

    const castKey = name.toLowerCase();
    const targets = [settlement, ...mirrorSettlements];

    if (action === 'remove') {
        let removed = false;
        for (const target of targets) {
            if (!target.cast) continue;
            for (const [k, entry] of Object.entries(target.cast)) {
                if (
                    k === castKey ||
                    (typeof entry?.name === 'string' && entry.name.toLowerCase() === castKey)
                ) {
                    delete target.cast[k];
                    removed = true;
                }
            }
        }
        const markedManual = recordManualCast(castKey);
        return {
            ok: true,
            created: removed || markedManual,
            action: 'remove',
            settlementId: settlement.id,
            name,
            state
        };
    }

    assert(
        typeof test.role === 'string' &&
        test.role.trim().length >= 3,
        'Cast entry requires a role (e.g. Innkeeper)'
    );

    const role = sanitizeChronicleText(test.role, 40);
    const blurb = sanitizeChronicleText(test.text, CHRONICLE_CONFIG.maxCastBlurbLength);

    assert(role.length >= 3, 'Cast role is too short');
    assert(blurb.length >= 5, 'Cast blurb is too short to be useful');

    const hasLookArg = test.look !== undefined && test.look !== null;
    const cleanedLook = hasLookArg ? sanitizeCastLook(test.look) : '';

    let entryRecord = null;
    let changed = false;

    for (const target of targets) {
        target.cast ||= {};
        let existingEntry = target.cast[castKey] || null;
        for (const [existingKey, entry] of Object.entries(target.cast)) {
            if (
                existingKey !== castKey &&
                typeof entry?.name === 'string' &&
                entry.name.toLowerCase() === castKey
            ) {
                existingEntry ||= entry;
                delete target.cast[existingKey];
            }
        }

        // Preserve existing `look` when a GM update omits it; manual edits may clear it.
        const resolvedLook = hasLookArg
            ? (cleanedLook.length >= 3 ? cleanedLook : (test.manual === true ? '' : (existingEntry?.look || '')))
            : (existingEntry?.look || '');

        const isNewThisSlot =
            Number.isInteger(test.replySlot) &&
            (!existingEntry || existingEntry.createdAtSlot === test.replySlot);

        const nextEntry = {
            name,
            role,
            ...(resolvedLook ? { look: resolvedLook } : {}),
            blurb,
            ...(isNewThisSlot ? { createdAtSlot: test.replySlot } : {})
        };

        if (
            !existingEntry ||
            existingEntry.name !== nextEntry.name ||
            existingEntry.role !== nextEntry.role ||
            (existingEntry.look || '') !== (nextEntry.look || '') ||
            existingEntry.blurb !== nextEntry.blurb
        ) {
            changed = true;
        }

        target.cast[castKey] = nextEntry;
        if (target.id === settlement.id) {
            entryRecord = nextEntry;
        }
    }

    const markedManual = recordManualCast(castKey);

    // Pinned names never return from the name ledger.
    state.world.usedNames ||= [];
    if (!state.world.usedNames.includes(name)) {
        state.world.usedNames.push(name);
    }

    return {
        ok: true,
        created: changed || markedManual,
        action: 'cast',
        settlementId: settlement.id,
        cast: clone(entryRecord),
        state
    };
}

/*
 * Canonical Chronicles state mutations: Enduring Crew Continuity traits,
 * per-region factual beats, and manual review requests. Never advances RNG.
 */
function resolveChronicleAction(test) {
    assert(
        test.state && typeof test.state === 'object',
        'Chronicle action requires saved state'
    );
    assert(
        [
            'set_trait',
            'retire_trait',
            'delete_trait',
            'add_beat',
            'edit_beat',
            'delete_beat',
            'request_review'
        ].includes(test.action),
        `Unsupported chronicle action: ${test.action}`
    );

    const state = clone(test.state);
    normalizeChroniclesState(state);
    const chron = state.chronicles;
    const isManual = test.manual === true;

    const recordManualId = (field, id) => {
        if (!isManual || !state.pendingBackgroundReply || !id) return false;
        state.pendingBackgroundReply[field] ||= [];
        if (state.pendingBackgroundReply[field].includes(id)) return false;
        state.pendingBackgroundReply[field].push(id);
        return true;
    };

    if (test.action === 'request_review') {
        const nextVal = typeof test.enabled === 'boolean'
            ? test.enabled
            : !chron.manualReviewRequested;
        const changed = chron.manualReviewRequested !== nextVal;
        chron.manualReviewRequested = nextVal;
        return {
            ok: true,
            created: changed,
            action: 'request_review',
            manualReviewRequested: nextVal,
            state
        };
    }

    if (test.action === 'set_trait') {
        const text = sanitizeChronicleText(
            test.text,
            CHRONICLE_CONFIG.maxTraitTextLength
        );
        assert(text.length >= 3, 'Crew trait must be at least 3 characters');

        const existingIds = new Set(chron.enduring.map(t => t.id));
        let id = test.id != null && String(test.id).trim().length > 0
            ? normalizeChronicleId(test.id)
            : '';

        if (!id) {
            const words = text
                .toLowerCase()
                .replace(/[^a-z0-9\s]+/g, ' ')
                .trim()
                .split(/\s+/)
                .filter(Boolean);
            const base = normalizeChronicleId(words.slice(0, 3).join('-')) || 'trait';
            id = base;
            let suffix = 2;
            while (existingIds.has(id)) {
                id = `${base}-${suffix++}`;
            }
        }
        assert(id.length > 0, 'Crew trait requires a valid id');

        const markedManual = recordManualId('manualTraitIds', id);
        const turnPos = Number.isInteger(test.turnPosition) ? test.turnPosition : 0;
        const existing = chron.enduring.find(entry => entry.id === id);

        if (existing) {
            if (existing.text === text && (!isManual || existing.source === 'manual')) {
                return {
                    ok: true,
                    created: markedManual,
                    action: 'set_trait',
                    change: 'unchanged',
                    trait: clone(existing),
                    state
                };
            }
            existing.text = text;
            existing.updatedTurn = turnPos;
            existing.source = isManual ? 'manual' : 'gm';
            return {
                ok: true,
                created: true,
                action: 'set_trait',
                change: 'updated',
                trait: clone(existing),
                state
            };
        }

        assert(
            chron.enduring.length < CHRONICLE_CONFIG.hardMaxEnduringTraits,
            `Enduring crew continuity is at its ${CHRONICLE_CONFIG.hardMaxEnduringTraits}-trait limit; retire or edit an older trait first`
        );

        const created = {
            id,
            text,
            createdTurn: turnPos,
            updatedTurn: turnPos,
            source: isManual ? 'manual' : 'gm'
        };
        chron.enduring.push(created);

        return {
            ok: true,
            created: true,
            action: 'set_trait',
            change: 'added',
            trait: clone(created),
            state
        };
    }

    if (test.action === 'retire_trait' || test.action === 'delete_trait') {
        const id = normalizeChronicleId(test.id);
        assert(id.length > 0, 'Trait removal requires an id');

        const index = chron.enduring.findIndex(entry => entry.id === id);
        const markedManual = recordManualId('manualTraitIds', id);

        if (index < 0) {
            return {
                ok: true,
                created: markedManual,
                action: test.action,
                change: 'missing',
                id,
                state
            };
        }

        const [removed] = chron.enduring.splice(index, 1);
        return {
            ok: true,
            created: true,
            action: test.action,
            change: 'removed',
            trait: removed,
            state
        };
    }

    // Region-scoped beat operations
    const zone = Number.isInteger(test.zone) ? test.zone : state.zone;
    assert(
        Number.isInteger(zone) && state.world?.zones?.[zone]?.visited === true,
        `Chronicle beat requires a visited region (zone ${zone})`
    );

    chron.regions[zone] ||= { beats: [] };
    if (!Array.isArray(chron.regions[zone].beats)) {
        chron.regions[zone].beats = [];
    }
    const beats = chron.regions[zone].beats;

    if (test.action === 'add_beat') {
        const text = sanitizeChronicleText(
            test.text,
            CHRONICLE_CONFIG.maxBeatTextLength
        );
        assert(text.length >= 5, 'Chronicle beat must be at least 5 characters');

        const tags = normalizeChronicleTags(test.tags);
        const dup = beats.find(
            b => String(b.text || '').toLowerCase() === text.toLowerCase()
        );
        if (dup) {
            const markedManual = recordManualId('manualBeatIds', dup.id);
            return {
                ok: true,
                created: markedManual,
                action: 'add_beat',
                change: 'unchanged',
                zone,
                beat: clone(dup),
                state
            };
        }

        assert(
            beats.length < CHRONICLE_CONFIG.maxBeatsPerRegion,
            `Region ${zone} has reached its ${CHRONICLE_CONFIG.maxBeatsPerRegion}-beat Chronicle limit; remove or edit an older beat first`
        );

        const turnPos = Number.isInteger(test.turnPosition) ? test.turnPosition : 0;
        const baseId = test.beatId
            ? normalizeChronicleId(test.beatId)
            : `beat-z${zone}-${worldHash(`${turnPos}:${text}`).toString(36)}`;
        let id = baseId || `beat-z${zone}-${beats.length + 1}`;
        let suffix = 2;
        while (beats.some(b => b.id === id)) {
            id = `${baseId}-${suffix++}`;
        }

        const beat = {
            id,
            text,
            tags,
            turnPosition: turnPos,
            source: isManual ? 'manual' : 'gm'
        };
        beats.push(beat);
        recordManualId('manualBeatIds', id);

        return {
            ok: true,
            created: true,
            action: 'add_beat',
            change: 'added',
            zone,
            beat: clone(beat),
            state
        };
    }

    const beatId = String(test.beatId || '').trim();
    assert(beatId.length > 0, 'Chronicle beat operation requires a beatId');
    const beatIndex = beats.findIndex(entry => entry.id === beatId);

    if (test.action === 'delete_beat') {
        const markedManual = recordManualId('manualBeatIds', beatId);
        if (beatIndex < 0) {
            return {
                ok: true,
                created: markedManual,
                action: 'delete_beat',
                change: 'missing',
                zone,
                beatId,
                state
            };
        }
        const [removed] = beats.splice(beatIndex, 1);
        return {
            ok: true,
            created: true,
            action: 'delete_beat',
            change: 'removed',
            zone,
            beat: removed,
            state
        };
    }

    // edit_beat
    assert(beatIndex >= 0, `Chronicle beat not found: ${beatId}`);
    const beat = beats[beatIndex];
    const text = sanitizeChronicleText(
        test.text,
        CHRONICLE_CONFIG.maxBeatTextLength
    );
    assert(text.length >= 5, 'Chronicle beat must be at least 5 characters');

    const tags = test.tags !== undefined
        ? normalizeChronicleTags(test.tags)
        : (beat.tags || []);
    const markedManual = recordManualId('manualBeatIds', beat.id);

    if (
        beat.text === text &&
        JSON.stringify(beat.tags || []) === JSON.stringify(tags)
    ) {
        return {
            ok: true,
            created: markedManual,
            action: 'edit_beat',
            change: 'unchanged',
            zone,
            beat: clone(beat),
            state
        };
    }

    beat.text = text;
    beat.tags = tags;
    if (isManual) beat.source = 'manual';

    return {
        ok: true,
        created: true,
        action: 'edit_beat',
        change: 'updated',
        zone,
        beat: clone(beat),
        state
    };
}

/*
 * Ongoing crew/social subplots (a guild hounding Q'tik for her build,
 * a recurring rivalry) travel with the crew across zones until marked
 * resolved. Active subplots inject into every handoff; resolved ones
 * are retained for the record but never printed again.
 */
function resolveSubplotAction(test) {
    assert(test.state && typeof test.state === 'object', 'Subplot action requires saved state');
    assert(
        typeof test.id === 'string' &&
        /^[A-Za-z0-9._:-]{1,60}$/.test(test.id),
        'Subplot requires a stable id'
    );
    assert(
        ['active', 'resolved'].includes(test.status),
        `Unsupported subplot status: ${test.status}`
    );

    const state = clone(test.state);
    state.world.subplots ||= {};

    const existing = state.world.subplots[test.id];

    if (test.status === 'resolved') {
        if (!existing) {
            assert(
                test.text && test.text.trim().length > 0,
                `Unknown subplot cannot be resolved without a description: ${test.id}`
            );
        }

        const text = typeof test.text === 'string'
            ? test.text
                .replace(/[\r\n]+/g, ' ')
                .replace(/[<>]/g, '')
                .replace(/\s{2,}/g, ' ')
                .trim()
                .slice(0, 300)
            : existing.text;

        state.world.subplots[test.id] = {
            id: test.id,
            status: 'resolved',
            text,
            resolvedAtZone: state.zone
        };

        return {
            ok: true,
            created: true,
            action: 'subplot',
            subplot: clone(state.world.subplots[test.id]),
            state
        };
    }

    const cleaned = String(test.text ?? '')
        .replace(/[\r\n]+/g, ' ')
        .replace(/[<>]/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim()
        .slice(0, 300);

    assert(cleaned.length >= 10, 'Subplot description is too short to be meaningful');

    // Updating an active subplot's description is allowed (escalations).
    const isNewThisSlot =
        Number.isInteger(test.replySlot) &&
        (!existing || existing.createdAtSlot === test.replySlot);

    state.world.subplots[test.id] = {
        id: test.id,
        status: 'active',
        text: cleaned,
        startedAtZone: existing?.startedAtZone ?? state.zone,
        ...(isNewThisSlot ? { createdAtSlot: test.replySlot } : {})
    };

    // resolveBatch() must receive the mutated clone or the subplot
    // disappears before the serialized campaign save can commit it.
    return {
        ok: true,
        created: true,
        action: 'subplot',
        subplot: clone(state.world.subplots[test.id]),
        state
    };
}

/*
 * Legacy compatibility shim: if the narrator emits <AETHERMOOR:SPINE_LOG>
 * out of habit, file it directly into the unified Regional Chronicles beat
 * list so there is never a second overlapping regional log.
 */
function resolveSpineLog(test) {
    assert(test.state && typeof test.state === 'object', 'Spine log requires saved state');
    assert(typeof test.log === 'string' && test.log.trim().length > 0, 'Spine log requires a non-empty log');

    const cleaned = sanitizeChronicleText(test.log, CHRONICLE_CONFIG.maxBeatTextLength);
    assert(cleaned.length >= 10, 'Spine log entry is too short to be meaningful');

    const added = resolveChronicleAction({
        state: test.state,
        action: 'add_beat',
        zone: test.state.zone,
        text: cleaned,
        tags: [],
        turnPosition: Number.isInteger(test.replySlot) ? test.replySlot : 0,
        manual: false
    });

    return {
        ok: true,
        created: added.created,
        action: 'spine_log',
        log: cleaned,
        state: added.state
    };
}

function resolveSuppliesAction(test) {
    assert(test.state && typeof test.state === 'object', 'Supplies action requires saved state');

    const state = clone(test.state);
    state.inventory ||= {};
    normalizeSuppliesInventory(state.inventory);

    const action = test.action || 'set';
    assert(['set', 'remove'].includes(action), `Unsupported supplies action: ${action}`);

    const list = state.inventory.supplies;

    const recordManualId = id => {
        if (test.manual !== true || !state.pendingBackgroundReply) return false;
        state.pendingBackgroundReply.manualSupplyIds ||= [];
        if (state.pendingBackgroundReply.manualSupplyIds.includes(id)) return false;
        state.pendingBackgroundReply.manualSupplyIds.push(id);
        return true;
    };

    if (action === 'remove') {
        const id = normalizeSupplyId(test.id);
        assert(id.length > 0, 'Removing a supply requires an item id');

        const index = list.findIndex(entry => entry.id === id);
        const markedManual = recordManualId(id);

        if (index < 0) {
            return {
                ok: true,
                created: markedManual,
                action: 'remove',
                change: 'missing',
                id,
                state
            };
        }

        const [removed] = list.splice(index, 1);
        return {
            ok: true,
            created: true,
            action: 'remove',
            change: 'removed',
            id,
            entry: removed,
            state
        };
    }

    const text = sanitizeSupplyText(test.text);
    assert(text.length > 0, 'Supply description cannot be empty');

    const existingIds = new Set(list.map(entry => entry.id));
    const id = test.id != null && String(test.id).trim().length > 0
        ? normalizeSupplyId(test.id)
        : deriveSupplyId(text, existingIds);

    assert(id.length > 0, 'Supply requires a valid id');

    const markedManual = recordManualId(id);
    const existing = list.find(entry => entry.id === id);

    if (existing) {
        if (existing.text === text) {
            return {
                ok: true,
                created: markedManual,
                action: 'set',
                change: 'unchanged',
                id,
                entry: clone(existing),
                state
            };
        }
        existing.text = text;
        return {
            ok: true,
            created: true,
            action: 'set',
            change: 'updated',
            id,
            entry: clone(existing),
            state
        };
    }

    assert(list.length < 40, 'Supplies list has reached the 40-item limit');
    const added = { id, text };
    list.push(added);

    return {
        ok: true,
        created: true,
        action: 'set',
        change: 'added',
        id,
        entry: clone(added),
        state
    };
}

/*
 * Direct-confirm herbalist exchange. Validates quantities, ownership,
 * and funds on one clone, then commits sales, purchases, and silver
 * atomically. No potion is equipped or used here.
 */
function resolveHerbalistAction(test) {
    assert(test.state && typeof test.state === 'object', 'Herbalist interaction requires saved state');
    const state = clone(test.state);
    const settlement = freeZoneSettlement(state);
    assert(settlement, 'Herbalist trade requires presence at a free settlement');

    assert(
        test.action === 'commit',
        `Unsupported herbalist action: ${test.action}`
    );

    const selection = test.basket?.choices;

    assert(
        Array.isArray(selection) && selection.length > 0,
        'Select at least one potion'
    );

    normalizeConsumableInventory(state.inventory);
    const discount = settlementRepDiscount(state, settlement);

    const seen = new Set();
    const choices = selection.map(choice => {

        assert(
            choice && ['buy', 'sell'].includes(choice.side) &&
            typeof choice.id === 'string',
            'Invalid herbalist choice'
        );

        const quantity = int(
            choice.quantity,
            'Herbalist quantity',
            1
        );

        const key = `${choice.side}:${choice.id}`;
        assert(!seen.has(key), `Duplicate herbalist choice: ${key}`);
        seen.add(key);

        const definition = consumableDefinition(choice.id);
        assert(definition, `Unknown consumable: ${choice.id}`);

        let owned = null;

        if (choice.side === 'buy') {
            assert(
                herbalistStock(state.zone).some(item =>
                    item.id === choice.id
                ),
                `The herbalist does not sell ${choice.id} here`
            );
        } else {
            owned = state.inventory.consumables.find(item =>
                item.id === choice.id
            );

            assert(
                owned && owned.quantity >= quantity,
                `Not enough ${choice.id} to sell`
            );
        }

        const displayName =
            (choice.side === 'sell' && owned?.name) ||
            cosmeticStockName(
                state,
                potionCosmeticStockKey(choice.id),
                definition.name
            );

        return {
            side: choice.side,
            id: choice.id,
            quantity,
            name: displayName,
            unitPrice: choice.side === 'buy'
                ? Math.floor(definition.buyPrice * (100 - discount.herbalistPct) / 100)
                : definition.sellPrice
        };
    });

    assert(choices.length > 0, 'Select at least one potion');

    const cost = choices
        .filter(choice => choice.side === 'buy')
        .reduce((total, choice) =>
            total + choice.unitPrice * choice.quantity, 0
        );

    const proceeds = choices
        .filter(choice => choice.side === 'sell')
        .reduce((total, choice) =>
            total + choice.unitPrice * choice.quantity, 0
        );

    const purseBefore = int(state.crew.purse, 'crew purse');
    const purseAfter = purseBefore + proceeds - cost;

    assert(
        purseAfter >= 0,
        `Herbalist trade would leave the crew ${-purseAfter}s short`
    );

    const quote = {
        settlementId: settlement.id,
        settlementName: settlement.label,
        zone: state.zone,
        choices,
        cost,
        proceeds,
        purseBefore,
        purseAfter
    };

    /*
     * This is one cloned state. If any check fails, runStoredMechanic()
     * saves none of the sales, purchases, or silver changes.
     */

    for (const choice of choices.filter(item =>
        item.side === 'sell'
    )) {
        const entry = state.inventory.consumables.find(item =>
            item.id === choice.id
        );

        entry.quantity -= choice.quantity;

        if (entry.quantity === 0) {
            state.inventory.consumables =
                state.inventory.consumables.filter(item =>
                    item.id !== choice.id
                );
        }
    }

    for (const choice of choices.filter(item =>
        item.side === 'buy'
    )) {
        let entry = state.inventory.consumables.find(item =>
            item.id === choice.id
        );

        if (!entry) {
            const definition = consumableDefinition(choice.id);
            entry = {
                id: choice.id,
                name: choice.name,
                type: definition.type,
                quantity: 0,
                recipient: null
            };
            state.inventory.consumables.push(entry);
        }

        entry.quantity += choice.quantity;
    }

    state.crew.purse = purseAfter;

    return {
        ok: true,
        created: true,
        action: 'commit',
        receipt: quote,
        state
    };
}

/*
 * Ordinary inn prices establish the civilian economy and do not scale
 * with zone. Meals and hot water are expenses only (not food buffs or
 * elapsed-time mechanics). Renting a room restores both protagonists to
 * full HP (diegetically requiring at least a 2-hour nap or overnight rest).
 * The GM dresses the purchased service locally; its saved ID and price
 * remain engine-owned.
 */

const INN_SERVICES = [
    { id: 'common_room', label: 'Common-room bed', price: 1 },
    { id: 'private_room', label: 'Private room', price: 2 },
    { id: 'luxurious_room', label: 'Luxurious room', price: 5 }
];

function resolveInnAction(test) {
    assert(test.state && typeof test.state === 'object', 'Inn interaction requires saved state');
    const state = clone(test.state);
    const settlement = freeZoneSettlement(state);
    assert(settlement, 'Inn services require presence at a free settlement');

    assert(
        test.action === 'commit',
        `Unsupported inn action: ${test.action}`
    );

    const requested = test.basket?.choices;

    assert(
        Array.isArray(requested) && requested.length > 0,
        'Choose at least one inn service'
    );

    const seen = new Set();
    const choices = requested.map(choice => {
        assert(
            choice && typeof choice.id === 'string',
            'Invalid inn service selection'
        );

        const service = INN_SERVICES.find(
            entry => entry.id === choice.id
        );

        assert(service, `Unknown inn service: ${choice.id}`);
        assert(!seen.has(service.id),
            `Duplicate inn service: ${service.id}`);
        seen.add(service.id);

        const quantity = int(
            choice.quantity,
            `${service.id} quantity`,
            1
        );

        const isRoom = [
            'common_room',
            'private_room',
            'luxurious_room'
        ].includes(service.id);

        assert(
            quantity <= (isRoom || service.id === 'hot_water' ? 1 : 20),
            `${service.label} exceeds its allowed quantity`
        );

        return {
            id: service.id,
            label: cosmeticStockName(
                state,
                `inn:${service.id}`,
                service.label
            ),
            quantity,
            unitPrice: service.price
        };
    });

    assert(
        choices.filter(choice =>
            ['common_room', 'private_room', 'luxurious_room']
                .includes(choice.id)
        ).length <= 1,
        'Choose at most one room type per inn exchange'
    );
    const discount = settlementRepDiscount(state, settlement);
    const rawCost = choices.reduce(
        (sum, choice) =>
            sum + choice.unitPrice * choice.quantity,
        0
    );
    const innDiscount = rawCost >= 3 ? discount.innFlatOff : 0;
    const cost = rawCost - innDiscount;
    const purseBefore = int(state.crew.purse, 'crew purse');
    const purseAfter = purseBefore - cost;

    assert(
        purseAfter >= 0,
        `Inn services would leave the crew ${-purseAfter}s short`
    );

    const quote = {
        settlementId: settlement.id,
        choices,
        cost,
        purseBefore,
        purseAfter
    };

    state.crew.purse = purseAfter;

    const rentedRoom = choices.find(choice =>
        ['common_room', 'private_room', 'luxurious_room'].includes(choice.id)
    );

    let restRecovery = null;

    if (rentedRoom) {
        const stats = derived(state.crew);
        const qtikBefore = state.crew.qtik.hp;
        const tansyBefore = state.crew.tansy.hp;

        state.crew.qtik.hp = stats.qtikMaxHp;
        state.crew.tansy.hp = stats.tansyMaxHp;
        state.crew.qtik.maxHp = stats.qtikMaxHp;
        state.crew.tansy.maxHp = stats.tansyMaxHp;

        restRecovery = {
            roomId: rentedRoom.id,
            roomLabel: rentedRoom.label,
            qtikHealed: stats.qtikMaxHp - qtikBefore,
            tansyHealed: stats.tansyMaxHp - tansyBefore,
            qtikHp: stats.qtikMaxHp,
            qtikMaxHp: stats.qtikMaxHp,
            tansyHp: stats.tansyMaxHp,
            tansyMaxHp: stats.tansyMaxHp
        };
    }

    return {
        ok: true,
        created: true,
        action: 'commit',
        receipt: quote,
        restRecovery,
        state
    };
}

/*
 * One cosmetic naming batch per zone, shared by its settlements.
 * Keys come from engine stock, never from the narrator. Names cannot
 * change item identity, stats, healing, price, rarity, or ownership.
 * This is also offered to an existing chat at its current settlement.
 */

function prewarmTargetZone(state) {
    if (!state?.currentJourney) return null;

    const nextZone = state.world?.zones?.[state.zone + 1];
    if (!nextZone || nextZone.visited === true) return null;

    const nextSettlement =
        state.world?.settlements?.[nextZone.primarySettlementId];

    if (
        nextSettlement &&
        state.currentJourney.destinationId === nextSettlement.locationId
    ) {
        return nextZone.number;
    }

    return null;
}

/*
 * Enduring regional fiction is independent of the MSQ spine.
 * Identity is established once from the retained assistant reply.
 * Missing identities on older saves are ordinary preparation work,
 * never a reason to regenerate a map or restart a regional story.
 */
function resolveRegionalIdentity(test) {
    assert(
        test.state && typeof test.state === 'object',
        'Regional identity requires saved state'
    );

    const state = clone(test.state);
    const zone = test.zone;
    const record = state.world?.zones?.[zone];

    assert(
        Number.isInteger(zone) &&
        zone === state.zone &&
        record?.visited === true,
        'Regional identity requires the current visited region'
    );

    const sameSlotSwipe =
        Number.isInteger(test.replySlot) &&
        record.regionalIdentity?.establishedAtSlot === test.replySlot &&
        record.regionalIdentity?.establishedForUserHash === test.userHash &&
        test.isSwipeOrRegen === true;

    if (record.regionalIdentity && !sameSlotSwipe) {
        return {
            ok: true,
            created: false,
            action: 'regional_identity',
            zone,
            state
        };
    }

    const input = test.identity;
    assert(
        input && typeof input === 'object' && !Array.isArray(input),
        'Regional identity requires a JSON object'
    );

    const identity = {};

    for (const key of [
        'inhabitants',
        'wayOfLife',
        'localCharacter',
        'outsiders'
    ]) {
        const value = input[key];

        assert(
            typeof value === 'string',
            `Invalid regional identity field: ${key}`
        );

        const cleaned = sanitizeNarrativeField(value, 500);

        assert(
            cleaned.length >= 10,
            `Regional identity ${key} must be at least 10 characters`
        );

        identity[key] = cleaned;
    }

    if (
        sameSlotSwipe &&
        Object.keys(identity).every(
            key => record.regionalIdentity[key] === identity[key]
        )
    ) {
        return {
            ok: true,
            created: false,
            action: 'regional_identity',
            zone,
            state
        };
    }

    record.regionalIdentity = {
        version: 1,
        ...identity,
        ...(Number.isInteger(test.replySlot)
            ? { establishedAtSlot: test.replySlot }
            : {}),
        ...(Number.isInteger(test.userHash)
            ? { establishedForUserHash: test.userHash }
            : {})
    };

    return {
        ok: true,
        created: true,
        action: 'regional_identity',
        zone,
        state
    };
}

function resolveZoneSpine(test) {
    assert(
        test.state && typeof test.state === 'object',
        'Zone spine requires saved state'
    );

    const state = clone(test.state);
    const targetZone = test.zone;

    assert(
        Number.isInteger(targetZone) && state.world?.zones?.[targetZone],
        `Unknown zone spine target: ${targetZone}`
    );

    const inCurrentZone =
        targetZone === state.zone &&
        !state.currentJourney;

    const prewarmingOnward = prewarmTargetZone(state) === targetZone;

    assert(
        inCurrentZone || prewarmingOnward,
        'Zone spine requires presence in its zone or an active journey toward it'
    );

    const zoneRecord = state.world.zones[targetZone];
    const sameSlotSwipe =
        Number.isInteger(test.replySlot) &&
        zoneRecord.spine?.establishedAtSlot === test.replySlot;

    if (zoneRecord.spine?.established === true && !sameSlotSwipe) {
        return {
            ok: true,
            created: false,
            action: 'apply',
            zone: targetZone,
            spine: clone(zoneRecord.spine),
            state
        };
    }

    const input = test.spine;
    assert(
        input && typeof input === 'object' && !Array.isArray(input),
        'Zone spine requires a JSON object'
    );

    const textLimits = {
        publicTension: [10, 800],
        hiddenTruth: [10, 800],
        bossConcept: [5, 450]
    };

    const cleanedSpine = {};
    for (const [key, [minLen, maxLen]] of Object.entries(textLimits)) {
        assert(
            typeof input[key] === 'string',
            `Invalid zone spine field: ${key}`
        );
        cleanedSpine[key] = sanitizeNarrativeField(input[key], maxLen);
        assert(
            cleanedSpine[key].length >= minLen,
            `Invalid zone spine field: ${key}`
        );
    }

    const rawFactions = Array.isArray(input.keyFactions)
        ? input.keyFactions
        : typeof input.keyFactions === 'string'
            ? input.keyFactions.split(/[,;]+/)
            : [];

    const keyFactions = rawFactions
        .map(entry => (typeof entry === 'string' ? sanitizeNarrativeField(entry, 100) : ''))
        .filter(entry => entry.length >= 2)
        .slice(0, 4);

    assert(
        keyFactions.length >= 1,
        'Zone spine requires at least 1 clean keyFaction or force'
    );

    const blueprint = zoneSpineBlueprint(state.world, targetZone);
    const chapterCount = 3 + (
        worldSelectionHash(`${state.world.seed}:arc-length:${targetZone}`) % 2
    );

    const nextPublicTension = cleanedSpine.publicTension;
    const nextHiddenTruth = cleanedSpine.hiddenTruth;
    const nextBossConcept = cleanedSpine.bossConcept;

    if (
        sameSlotSwipe &&
        zoneRecord.spine.publicTension === nextPublicTension &&
        zoneRecord.spine.hiddenTruth === nextHiddenTruth &&
        zoneRecord.spine.bossConcept === nextBossConcept &&
        JSON.stringify(zoneRecord.spine.keyFactions) === JSON.stringify(keyFactions)
    ) {
        return {
            ok: true,
            created: false,
            action: 'apply',
            zone: targetZone,
            spine: clone(zoneRecord.spine),
            state
        };
    }

    zoneRecord.spine = {
        established: true,
        locusId: blueprint.locus.id,
        populaceId: blueprint.populace.id,
        driverId: blueprint.driver.id,
        approachId: blueprint.approach.id,
        publicTension: nextPublicTension,
        hiddenTruth: nextHiddenTruth,
        keyFactions,
        bossConcept: nextBossConcept,
        chapterCount,
        ...(Number.isInteger(test.replySlot) ? { establishedAtSlot: test.replySlot } : {})
    };

    if (
        !Array.isArray(zoneRecord.onwardOptions) ||
        zoneRecord.onwardOptions.length !== 3
    ) {
        zoneRecord.onwardOptions = buildOnwardOptions(state.world, targetZone);
    }

    return {
        ok: true,
        created: true,
        action: 'apply',
        zone: targetZone,
        spine: clone(zoneRecord.spine),
        state
    };
}

function zoneExplorationProgress(state, zone = state.zone) {
    const mapNodes = Object.values(state.world?.zones?.[zone]?.regionMap?.nodes || {})
        .filter(node => node?.kind !== 'border');
    const totalNodes = mapNodes.length;
    const exploredNodes = mapNodes.filter(node => node.explored === true).length;
    const mapRatio = totalNodes > 0 ? exploredNodes / totalNodes : 0;

    const nonMsqInstancesCleared = Object.values(state.instances || {}).filter(
        inst =>
            inst?.zone === zone &&
            inst.status === 'exhausted' &&
            !String(inst.questId || '').startsWith('msq-')
    ).length;

    const sideQuestsCompleted = (ensureQuestJournal(state).completed || []).filter(
        q => q?.isMsq !== true && (q.seed?.zone ?? zone) === zone
    ).length;

    const denom = totalNodes > 0 ? totalNodes : 10;
    const effective = Math.min(
        1,
        (exploredNodes + nonMsqInstancesCleared * 2.5 + sideQuestsCompleted * 1.25) / denom
    );

    return {
        totalNodes,
        exploredNodes,
        mapRatio,
        nonMsqInstancesCleared,
        sideQuestsCompleted,
        effective
    };
}

function msqChapterThreshold(nextChapter, totalChapters) {
    if (nextChapter <= 1) return 0;
    if (nextChapter >= totalChapters) return 0.8;
    const ratio = (nextChapter - 1) / Math.max(1, totalChapters - 1);
    return Number((0.1 + ratio * 0.65).toFixed(2));
}

/*
 * Acceptance grants the MSQ ownership of its regional Boss.
 * Showdowns use a persistent linked overland encounter.
 * Strongholds and Dungeons use a linked Boss Chamber.
 * Historical independent dungeons retain their discovery records.
 */

function linkClimaxToZoneDungeon(state, quest) {
    const zone = quest.msq?.zone ?? quest.seed?.zone ?? state.zone;
    const zoneRecord = savedZoneRecord(state, zone);
    const adventure = regionalAdventure(state, zone);

    assert(
        quest.status === 'in_progress',
        'Accept the Main Story climax before binding its Boss'
    );

    assert(
        zone === state.zone,
        'The regional climax belongs to another zone'
    );

    const mode = quest.msq?.climaxMode || 'dungeon';

    if (adventure) {
        assert(
            adventure.climaxMode === mode,
            'The climax does not match its saved regional adventure'
        );

        assert(
            !adventure.climaxQuestId ||
            adventure.climaxQuestId === quest.id,
            'Another quest owns this regional climax'
        );

        adventure.climaxQuestId = quest.id;
        adventure.climaxAccepted = true;
    }

    if (mode === 'showdown') {
        quest.instanceId = null;
        quest.usesQuestInstance = false;

        const node =
            zoneRecord.regionMap?.nodes?.[quest.destinationId];

        if (node) {
            node.featureNote = 'Main Story Showdown';
        }

        return null;
    }

    if (adventure) {
        const entranceNodeId =
            zoneRecord.regionMap.knownInstanceNodeId;

        const entranceNode =
            zoneRecord.regionMap.nodes[entranceNodeId];

        assert(
            entranceNode?.kind === 'wild',
            'Climax entrance is missing from the regional map'
        );

        assert(
            !entranceNode.instanceId ||
            entranceNode.instanceId === `instance-z${zone}-known`,
            'Another instance occupies the reserved climax location'
        );

        if (!zoneRecord.dungeon) {
            const plan = buildDungeonPlan(
                state,
                zone,
                entranceNodeId
            );

            plan.format = mode;
            plan.discovered = true;
            plan.spineLinked = true;
            plan.revealedByQuestId = quest.id;
            plan.clueAnchors = [];

            if (mode === 'stronghold') {
                plan.wings = plan.wings.slice(0, 2);
            }

            zoneRecord.dungeon = plan;
        }

        ensureKnownInstance(state);
    }

    const dungeon = zoneRecord.dungeon;

    const dungeonInstance =
        state.instances?.[`instance-z${zone}-known`];

    const bossRoom =
        dungeonInstance?.rooms?.boss_chamber;

    if (
        !dungeon?.established ||
        !bossRoom?.threat ||
        bossRoom.threatStatus === 'cleared'
    ) {
        /*
         * Historical saves may have cleared the former independent
         * dungeon. New adventures must always have a real Boss room.
         */
        assert(
            !adventure,
            'The saved regional climax is missing its Boss Chamber'
        );

        quest.msq.climaxMode = 'showdown';
        quest.instanceId = null;
        quest.usesQuestInstance = false;
        return null;
    }

    assert(
        !dungeonInstance.bossBoundQuestId ||
        dungeonInstance.bossBoundQuestId === quest.id,
        'Another Main Story quest already owns this Boss Chamber'
    );

    dungeonInstance.bossBoundQuestId = quest.id;

    bossRoom.requiresClimaxBinding = true;
    bossRoom.threat.questId = quest.id;
    bossRoom.threat.targetId = quest.targetId;

    quest.instanceId = dungeonInstance.id;
    quest.usesQuestInstance = false;
    quest.destinationId = dungeon.entranceNodeId;

    if (adventure) {
        dungeonInstance.questId = quest.id;

        const node =
            zoneRecord.regionMap.nodes[dungeon.entranceNodeId];

        node.instanceId = dungeonInstance.id;
        node.featureNote = mode === 'stronghold'
            ? 'Main Story Stronghold'
            : 'Main Story Dungeon';

        if (dungeonInstance.presentation?.established !== true) {
            dungeonInstance.label = mode === 'stronghold'
                ? `Main Story Stronghold (${zoneDisplayName(state, zone)})`
                : `Main Story Dungeon (${zoneDisplayName(state, zone)})`;

            const place = state.places?.[quest.destinationId];

            if (place) {
                place.label = dungeonInstance.label;
                place.instanceId = dungeonInstance.id;
                place.kind = 'instance_entrance';
            }
        }
    } else if (dungeon.discovered !== true) {
        // Historical regions retain their original clue hunt.
        dungeon.urgency = true;
        ensureZoneDungeon(state, zone);
    }

    const lead = state.leads?.[`quest-lead-${quest.id}`];

    if (lead) {
        lead.targetId = quest.destinationId;
        lead.label = `${quest.title}: ${regionNodeDisplayLabel(
            state,
            zoneRecord.regionMap,
            quest.destinationId
        )}`;
    }

    return dungeonInstance.id;
}

/*
 * GM quest proposals. The narrator may propose an organic plot as a
 * quest via <AETHERMOOR:PROPOSE_QUEST> — fiction only (title, pitch,
 * kind). The engine owns everything mechanical: it stores the proposal
 * for player review, and on acceptance builds the quest through the
 * normal resolveQuestSeed path (engine-rolled archetype, payout,
 * destination pinning), substituting only the GM's pitch as the quest's
 * dressing. One pending proposal at a time, per-zone suppression, and
 * proposals are only valid in free scenes.
 */
function sanitizeProposalText(value, maxLen) {
    return String(value ?? '')
        .replace(/[\r\n]+/g, ' ')
        .replace(/[<>]/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim()
        .slice(0, maxLen);
}

function resolveGmQuestProposal(test) {
    assert(
        test.state && typeof test.state === 'object',
        'GM quest proposal requires saved state'
    );
    assert(
        ['propose', 'accept', 'decline', 'suppress'].includes(test.action),
        `Unsupported GM proposal action: ${test.action}`
    );

    const state = clone(test.state);
    state.gmQuestProposals ||= { pending: null, suppressedZones: {} };
    ensureQuestJournal(state);

    if (['accept', 'decline'].includes(test.action)) {
        assert(
            test.proposalId &&
            state.gmQuestProposals.pending?.id === test.proposalId,
            'This proposal changed. Reopen World to review the current proposal.'
        );
    }

    if (test.action === 'suppress') {
        state.gmQuestProposals.pending = null;
        if (state.gmQuestProposals.suppressedZones[state.zone] !== true) {
            state.gmQuestProposals.suppressedZones[state.zone] = true;
        }
        return {
            ok: true,
            action: 'suppress',
            zone: state.zone,
            state
        };
    }

    if (test.action === 'decline') {
        assert(
            state.gmQuestProposals.pending,
            'There is no pending GM proposal to decline'
        );
        state.gmQuestProposals.pending = null;
        return {
            ok: true,
            action: 'decline',
            state
        };
    }

    if (test.action === 'accept') {
        const pending = state.gmQuestProposals.pending;
        assert(pending, 'There is no pending GM proposal to accept');
        assert(
            pending.zone === state.zone,
            'The pending GM proposal belongs to another zone'
        );
        assert(
            !['active', 'spotted'].includes(state.encounter?.status) &&
            !state.currentJourney &&
            !state.activeInstanceId,
            'Resolve travel or combat before accepting the proposal'
        );

        // Synthetic locked trigger: reuses the full quest assembly path
        // (archetype roll, V2 structure, payout, destination pinning).
        const inquiryId = `gm-${pending.id}`;
        state.inquiries ||= {};
        state.inquiries[`rumor:${inquiryId}`] = {
            id: inquiryId,
            type: 'rumor',
            zone: state.zone,
            roll: 1,
            result: 'genuine_unclaimed_quest_or_dungeon_hook',
            lootSeed: null,
            questSeed: {
                source: 'social',
                roll: 1,
                result: 'genuine_unclaimed_quest_or_dungeon_hook'
            },
            questSeedConsumed: false
        };

        const issuer = questIssuerSettlement(state);
        const offered = resolveQuestSeed({
            state,
            inquiryId,
            zone: state.zone,
            settlementId: issuer.id,
            forcedArchetypeId: pending.questKind === 'site' ? 'local_bounty' : 'field_job'
        });

        offered.quest.title = pending.title;
        offered.quest.labelEstablished = true;
        if (typeof pending.pitch === 'string' && pending.pitch.length >= 10) {
            // The pitch is scene prose, not an objective. Copying it into
            // currentGate.objective overflowed the quest window and clipped
            // the sentence mid-word. The engine's authored objective
            // ("Recover X from Y.") is already short and correct; the
            // narrator dresses the pitch in prose.
            offered.quest.pitch = pending.pitch;
        }

        if (pending.questKind !== 'site') {
            const decisiveDiscovery = offered.quest.discoveries?.find(
                item => item.id === offered.quest.turnIn?.discoveryId
            );
            if (decisiveDiscovery) {
                decisiveDiscovery.name = pending.title;
                decisiveDiscovery.hidingPlace = 'where the objective of this contract is resolved';
            }
        }

        offered.state.gmQuestProposals.pending = null;

        const accepted = resolveQuestAction({
            state: offered.state,
            questId: offered.quest.id,
            action: 'accept'
        });

        return {
            ok: true,
            action: 'accept',
            quest: clone(accepted.quest),
            state: accepted.state
        };
    }

    // action === 'propose'
    assert(
        !['active', 'spotted'].includes(state.encounter?.status) &&
        !state.currentJourney &&
        !state.activeInstanceId,
        'GM quest proposals are only valid in a free scene'
    );
    assert(
        state.gmQuestProposals.suppressedZones[state.zone] !== true,
        'GM quest proposals are suppressed for this zone'
    );
    const sameSlotSwipe =
        Number.isInteger(test.replySlot) &&
        state.gmQuestProposals.pending?.replySlot === test.replySlot;
    assert(
        !state.gmQuestProposals.pending || sameSlotSwipe,
        'A GM proposal is already awaiting the player\'s decision'
    );

    const title = sanitizeProposalText(test.title, 80);
    const pitch = sanitizeProposalText(test.pitch, 300);
    const kind = ['local', 'site'].includes(test.questKind)
        ? test.questKind
        : 'local';

    assert(
        title.length >= 3,
        'GM quest proposal needs a title (3+ characters)'
    );
    assert(
        pitch.length >= 10,
        'GM quest proposal needs a pitch (10+ characters)'
    );

    if (
        sameSlotSwipe &&
        state.gmQuestProposals.pending.title === title &&
        state.gmQuestProposals.pending.pitch === pitch &&
        state.gmQuestProposals.pending.questKind === kind
    ) {
        return {
            ok: true,
            created: false,
            action: 'propose',
            proposal: clone(state.gmQuestProposals.pending),
            state
        };
    }

    const proposal = {
        id: `${state.zone}-${worldHash(`${title}:${pitch}`).toString(36)}`,
        zone: state.zone,
        questKind: kind,
        title,
        pitch,
        createdAtStep: test.proposalStepId || null,
        ...(Number.isInteger(test.replySlot) ? { replySlot: test.replySlot } : {})
    };
    state.gmQuestProposals.pending = proposal;

    return {
        ok: true,
        created: true,
        action: 'propose',
        proposal: clone(proposal),
        state
    };
}

function ensureZoneMsqRecord(state, zone = state.zone) {
    const zoneRecord = state.world?.zones?.[zone];
    const spine = zoneRecord?.spine;

    if (!zoneRecord || spine?.established !== true) {
        return null;
    }

    if (!zoneRecord.msq) {
        zoneRecord.msq = {
            status: 'active',
            chapter: 0,
            completedChapters: 0,
            totalChapters: Number(spine.chapterCount) || 3,
            activeQuestId: null,
            lastArchetypeId: null,
            pendingBeatDelay: 0
        };
    }

    return zoneRecord.msq;
}

function buildMsqChapterQuest(state, zone, { atSettlement = true } = {}) {
    const zoneRecord = savedZoneRecord(state, zone);
    const spine = zoneRecord.spine;
    const msq = ensureZoneMsqRecord(state, zone);

    assert(
        spine?.established === true && msq?.status === 'active',
        `Zone ${zone} has no active MSQ spine`
    );

    const issuerSettlement = savedPrimarySettlement(state, zone);
    const repRecord = state.reputation?.[issuerSettlement.reputationKey] || {
        tier: 'Unknown',
        steps: 0
    };

    const nextChapter = Number(msq.chapter || 0) + 1;
    const total = Number(msq.totalChapters || spine.chapterCount || 3);
    const isClimax = nextChapter >= total;
    const revealChapter = Math.max(2, total - 1);

    /*
     * New regional maps already own their chosen climax format.
     * Existing maps retain their historical dungeon instead of
     * generating an independent Showdown beside a sealed dungeon.
     */
    const adventure = regionalAdventure(state, zone);

    const climaxMode = isClimax
        ? adventure?.climaxMode || 'dungeon'
        : null;

    const phase = isClimax
        ? 'finale'
        : nextChapter >= revealChapter
            ? 'escalation'
            : 'opening';

    let archetype;
    const gates = 1;
    let terminalThreat;

    const locusId = spine.locusId || (spine.axisId === 'faction_friction' ? 'settlement_civic' : 'wilds_autonomous');
    const approachId = spine.approachId || 'trail_of_escalation';
    const isSelfDirected = locusId !== 'settlement_civic';

    if (isClimax) {
        archetype = QUEST_ARCHETYPES.find(entry => entry.id === 'local_bounty');
        terminalThreat = { kind: 'boss', zone, roll: null };
    } else {
        const poolByApproach = {
            indirect_countermeasure: ['sealed_cache', 'courier_recovery', 'field_job', 'dormant_hazard'],
            weaken_network: ['local_bounty', 'dormant_hazard', 'field_job', 'courier_recovery'],
            race_for_leverage: ['sealed_cache', 'courier_recovery', 'field_job', 'local_bounty'],
            trail_of_escalation: ['field_job', 'missing_person', 'dormant_hazard', 'local_bounty']
        };
        const poolIds = poolByApproach[approachId] || poolByApproach.trail_of_escalation;

        const candidates = poolIds
            .map(id => QUEST_ARCHETYPES.find(entry => entry.id === id))
            .filter(Boolean);
        const nonRepeating = candidates.filter(
            entry => entry.id !== msq.lastArchetypeId
        );
        const pickPool = nonRepeating.length > 0 ? nonRepeating : candidates;
        archetype = pickPool[roll(state, pickPool.length) - 1];
        terminalThreat = { kind: 'elite_escort', zone, roll: null };
    }

    const scenarios = eligibleQuestScenarios(
        state,
        archetype,
        zone,
        null,
        'overland'
    );

    const authored = buildQuestFacts(
        state,
        archetype,
        zone,
        scenarios
    );

    const isSiteBeat =
        isClimax ||
        ['local_bounty', 'dormant_hazard'].includes(archetype.id) ||
        (archetype.id === 'missing_person' && authored.variantId === 'abducted');
    const inTown =
        !isSelfDirected &&
        atSettlement &&
        !isSiteBeat &&
        archetype.id === 'field_job' &&
        roll(state, 2) === 1;
    if (inTown) {
        authored.facts.place = issuerSettlement.label;
    }

    if (isSelfDirected) {
        delete authored.facts.sponsor;
        if (archetype.id === 'field_job') {
            authored.pitch =
                'An on-site technical, investigative, or disruption step out in the region is needed to make headway against the regional threat.';
        } else if (archetype.id === 'courier_recovery') {
            authored.pitch =
                'A needed key, manual, component, or countermeasure lies out in the region and must be secured before the climactic showdown.';
            authored.facts.item = 'the needed key, manual, or countermeasure';
        } else if (archetype.id === 'sealed_cache') {
            authored.pitch =
                'A sealed Pre-Calamity stash or compartment holds records, keys, or hardware useful against the regional crisis.';
        } else if (archetype.id === 'local_bounty' && !isClimax) {
            authored.pitch =
                'An entrenched hostile element out in the region must be cleared to open the way forward.';
        }
    }

    if (archetype.id === 'local_bounty') {
        authored.facts.threat = isClimax
            ? spine.bossConcept
            : 'the entrenched non-human hostile force holding the site';
        if (isClimax) {
            authored.pitch =
                `The regional crisis reaches its breaking point against ${spine.bossConcept}.`;
        }
    }

    const structureV2 = buildQuestV2PlanForOffer(
        state,
        archetype,
        gates,
        authored.facts,
        authored.variantId
    );

    assert(
        structureV2?.version === 2 &&
        Array.isArray(structureV2.gates) &&
        structureV2.gates.length === gates,
        `MSQ chapter ${nextChapter} lacks a complete V2 plan`
    );

    const silverUnit = zoneContractSilverUnit(state, zone);

    const finalQuestXp = scaledContractXp(
        state.crew.level,
        isClimax ? 0.30 : 0.22
    );

    const silverPayout =
        silverUnit * (isClimax ? 6 : 4);

    const repSteps = isClimax ? 3 : 2;

    const problemLens = !isSiteBeat ? pickQuestProblemLens(state) : null;

    const questGatesData = clone(structureV2.gates);
    const quest = {
        id: `msq-z${zone}-ch${nextChapter}-${archetype.id}`,
        title: isClimax
            ? 'Main Story Climax · Regional Showdown'
            : `Main Story Ch. ${nextChapter} · ${archetype.label}`,
        rank: null,
        contractType: isClimax ? 'msq_climax' : isSiteBeat ? 'site' : 'local',
        inTown,
        ...(problemLens ? { problemLens } : {}),
        isMsq: true,
        msq: {
            zone,
            chapter: nextChapter,
            isClimax,
            phase,
            offeredAtSettlement: atSettlement,
            offerNarrated: false,
            ...(climaxMode ? { climaxMode } : {})
        },
        archetype: {
            id: archetype.id,
            label: archetype.label
        },
        variant: authored.variantId ? { id: authored.variantId } : null,
        gates,
        gatesData: questGatesData,
        structureV2,
        status: 'offered',
        seed: {
            zone,
            repTier: repRecord.tier,
            source: 'msq',
            channel: 'msq',
            archetypeId: archetype.id,
            variantId: authored.variantId,
            terminalThreat
        },
        pitch: authored.pitch,
        facts: authored.facts,
        coreTruth: authored.truth,
        currentGate: { ...questGatesData[0] },
        objectiveResolution: null,
        payout: {
            xp: finalQuestXp,
            silver: silverPayout,
            repSteps,
            xpBasisType: 'next_xp_fraction'
        },
        salvage: null,
        terminalThreat: {
            kind: terminalThreat.kind,
            zone: terminalThreat.zone,
            revealed: false,
            resolved: false
        },
        town: issuerSettlement.reputationKey,
        originSettlementId: issuerSettlement.id,
        originLocationId: issuerSettlement.locationId,
        repTierAtOffer: repRecord.tier,
        requiresDelivery: archetype.id === 'courier_recovery'
            ? !isSelfDirected
            : !['sealed_cache', 'field_job'].includes(archetype.id)
    };

    quest.targetId = `quest-target-${quest.id}`;

    for (const gate of quest.gatesData) {
        if (gate.trigger === 'linked_combat') {
            gate.linkedTargetId = quest.targetId;
        }
    }
    if (quest.currentGate?.trigger === 'linked_combat') {
        quest.currentGate.linkedTargetId = quest.targetId;
    }

    /*
     * An offered climax reserves its destination but cannot unlock
     * its Boss. The actual binding happens only after acceptance.
     */
    if (isClimax && adventure) {
        const destinationId =
            reservedRegionalObjectiveId(state, zone);

        assert(
            destinationId &&
            zoneRecord.regionMap?.nodes?.[destinationId],
            'Regional climax has no reserved map destination'
        );

        quest.destinationId = destinationId;
        quest.usesQuestInstance = false;
        adventure.climaxQuestId = quest.id;
    }

    registerQuestDestination(state, quest);

    if (isClimax && !adventure) {
        /*
         * Old regions retain their existing physical dungeon.
         * Preserve the destination without granting Boss access.
         */
        const historicalDungeon = zoneRecord.dungeon;
        const historicalSite =
            state.instances?.[`instance-z${zone}-known`];

        if (
            historicalDungeon?.established &&
            historicalSite?.rooms?.boss_chamber?.threatStatus !== 'cleared' &&
            historicalSite?.rooms?.boss_chamber?.threat
        ) {
            quest.destinationId = historicalDungeon.entranceNodeId;
            quest.instanceId = historicalSite.id;
            quest.usesQuestInstance = false;

            const lead = state.leads?.[`quest-lead-${quest.id}`];

            if (lead) {
                lead.targetId = quest.destinationId;
            }
        } else {
            quest.msq.climaxMode = 'showdown';
            quest.instanceId = null;
            quest.usesQuestInstance = false;
        }
    }

    saveQuestToJournal(state, quest);

    prepareRetrievalQuestDiscovery(quest);
    prepareV2QuestDiscoveries(quest);
    validateRetrievalQuestDiscoveries(quest);

    msq.chapter = nextChapter;
    msq.activeQuestId = quest.id;
    msq.lastArchetypeId = archetype.id;
    msq.pendingBeatDelay = 0;

    return quest;
}

function resolveMsqAction(test) {
    assert(
        test.state && typeof test.state === 'object',
        'MSQ check requires saved state'
    );

    const state = clone(test.state);
    const zone = state.zone;
    const map = state.world?.zones?.[zone]?.regionMap;

    // Arrival wilderness is exploration time, not an automatic MSQ hook.
    // Older maps and Thornhaven retain their existing opening behavior.
    if (map?.entryNodeId && map.settlementReached !== true) {
        return {
            ok: true, created: false,
            action: 'check', quest: null, state
        };
    }

    const msq = ensureZoneMsqRecord(state, zone);

    if (
        !msq ||
        msq.status !== 'active' ||
        state.currentJourney ||
        state.activeInstanceId ||
        ['active', 'spotted'].includes(state.encounter?.status)
    ) {

        return {
            ok: true,
            created: false,
            action: 'check',
            quest: null,
            state
        };
    }

    const journal = ensureQuestJournal(state);
    const hasCompletedClimax = journal.completed.some(
        quest =>
            quest?.isMsq === true &&
            (quest.msq?.zone ?? quest.seed?.zone) === zone &&
            (quest.msq?.isClimax === true || quest.msq?.phase === 'finale')
    );

    if (
        hasCompletedClimax ||
        Number(msq.completedChapters || 0) >= Number(msq.totalChapters || 0)
    ) {
        msq.status = 'completed';
        msq.activeQuestId = null;
        msq.pendingBeatDelay = 0;
        return {
            ok: true,
            created: true,
            action: 'check',
            quest: null,
            state
        };
    }

    const hasOpenMsq = [...journal.offered, ...journal.accepted].some(
        quest =>
            quest?.isMsq === true &&
            (quest.msq?.zone ?? quest.seed?.zone) === zone &&
            ['offered', 'in_progress'].includes(quest.status)
    );

    if (hasOpenMsq) {
        return {
            ok: true,
            created: false,
            action: 'check',
            quest: null,
            state
        };
    }

    const atSettlement = Object.values(state.world?.settlements || {}).some(
        entry =>
            entry.locationId === state.currentLocationId &&
            entry.zone === zone
    );
    const zoneRecord = state.world?.zones?.[zone];
    const progress = zoneExplorationProgress(state, zone);
    const nextChapter = Number(msq.chapter || 0) + 1;
    const totalChapters = Number(msq.totalChapters || zoneRecord?.spine?.chapterCount || 3);
    const isClimax = nextChapter >= totalChapters;
    const threshold = msqChapterThreshold(nextChapter, totalChapters);
    const mapMostlyDone = progress.totalNodes > 0 && progress.mapRatio >= 0.85;
    if (Number(msq.pendingBeatDelay || 0) > 0 && !mapMostlyDone) {
        return {
            ok: true,
            created: false,
            action: 'check',
            quest: null,
            state
        };
    }

    if (nextChapter > 1 && !mapMostlyDone) {
        if (progress.effective < threshold) {
            return {
                ok: true,
                created: false,
                action: 'check',
                quest: null,
                state
            };
        }
        if (isClimax && progress.totalNodes > 0 && progress.mapRatio < 0.55) {
            return {
                ok: true,
                created: false,
                action: 'check',
                quest: null,
                state
            };
        }
    }

    // Opening chapter: gentle 50% roll per turn in town so it doesn't always
    // fire on turn 1, or guaranteed as soon as the crew steps out to explore.
    if (nextChapter === 1 && atSettlement && progress.exploredNodes <= 1 && test.checkId) {
        if (msq.lastOpeningCheckId === test.checkId) {
            return {
                ok: true,
                created: false,
                action: 'check',
                quest: null,
                state
            };
        }

        msq.lastOpeningCheckId = test.checkId;

        if (roll(state, 2) !== 1) {
            return {
                ok: true,
                created: true,
                action: 'check',
                deferredOpening: true,
                quest: null,
                state
            };
        }
    }

    const quest = buildMsqChapterQuest(state, zone, { atSettlement });

    return {
        ok: true,
        created: true,
        action: 'check',
        quest,
        state
    };
}

/*
 * Cosmetic naming entries for ordinary Blacksmith commissions.
 * Keystone commissions keep their ability names rather than regional
 * names, so no per-zone Keystone naming entries are requested.
 */
const BLACKSMITH_COMMISSION_SLOTS = [
    { owner: 'tansy', slot: 'weapon', label: 'Focus' },
    { owner: 'tansy', slot: 'gloves', label: 'Bracers' },
    { owner: 'tansy', slot: 'chest', label: 'Chest' },
    { owner: 'tansy', slot: 'trousers', label: 'Trousers' },
    { owner: 'tansy', slot: 'headgear', label: 'Headgear' },
    { owner: 'tansy', slot: 'boots', label: 'Boots' },
    { owner: 'tansy', slot: 'ring1', label: 'Ring 1' },
    { owner: 'tansy', slot: 'ring2', label: 'Ring 2' },
    { owner: 'qtik', slot: 'ring1', label: 'Ring 1' },
    { owner: 'qtik', slot: 'ring2', label: 'Ring 2' },
    { owner: 'qtik', slot: 'wristCuffs', label: 'Wrist Cuffs' }
];

function stockNamingEntries(state, targetZone = state.zone) {
    const worldEntries = [];
    const zoneRecord = state.world?.zones?.[targetZone];
    const settlement = zoneRecord
        ? state.world?.settlements?.[zoneRecord.primarySettlementId]
        : null;

    if (zoneRecord && zoneRecord.nameSource !== 'established') {
        worldEntries.push({
            key: 'world:region_name',
            description:
                `evocative region name for this ${zoneRecord.geography?.description || 'region'} ` +
                `(${zoneRecord.flavor?.label || 'Post-Calamity Frontier'})`
        });
    }

    if (settlement && settlement.nameEstablished !== true) {
        worldEntries.push({
            key: 'world:settlement_name',
            description:
                `evocative main settlement name fitting this ${zoneRecord?.geography?.description || 'region'} ` +
                `(${zoneRecord?.flavor?.label || 'Post-Calamity Frontier'})`
        });
    }

    const knownInstance =
        state.instances?.[`instance-z${targetZone}-known`];

    /*
     * New regional climax sites receive their identity when visited.
     * Preserve cosmetic naming for existing historical dungeons only.
     */
    if (
        knownInstance &&
        !regionalAdventure(state, targetZone) &&
        knownInstance.presentation?.established !== true
    ) {
        worldEntries.push({
            key: 'world:known_instance_name',
            description:
                `evocative name for the region's main known dungeon or delve site fitting this ${zoneRecord?.geography?.description || 'region'} ` +
                `(${zoneRecord?.flavor?.label || 'Post-Calamity Frontier'})`
        });
    }

    const nextZoneRecord = state.world?.zones?.[targetZone + 1];
    if (
        Array.isArray(zoneRecord?.onwardOptions) &&
        nextZoneRecord?.visited !== true
    ) {
        zoneRecord.onwardOptions.forEach((option, index) => {
            const slot = index + 1;
            if (!option.regionName) {
                worldEntries.push({
                    key: `onward:${slot}:region`,
                    description:
                        `evocative region name for the ${option.direction} onward road ` +
                        `(${option.geographyLabel} · ${option.flavorLabel})`
                });
            }
            if (!option.settlementName) {
                worldEntries.push({
                    key: `onward:${slot}:settlement`,
                    description:
                        `evocative main settlement name for the ${option.direction} onward road ` +
                        `(${option.geographyLabel} · ${option.flavorLabel})`
                });
            }
        });
    }

    const gear = BLACKSMITH_COMMISSION_SLOTS.map(entry => ({
        key: `gear:${entry.owner}:${entry.slot}:standard`,
        description:
            `${entry.owner === 'qtik' ? "Q'tik" : 'Tansy'} ` +
            entry.label
    }));

    const potions = herbalistStock(targetZone)
        .filter(item => item.type === 'potion')
        .map(item => ({
            key: `potion:${item.id}`,
            description:
                `${item.id.startsWith('basic_')
                    ? 'basic'
                    : 'mid-tier'} healing potion`
        }));

    return [...worldEntries, ...gear, ...potions];
}

function resolveStockNames(test) {
    assert(
        test.state && typeof test.state === 'object',
        'Stock naming requires saved state'
    );

    const state = clone(test.state);
    const targetZone = test.zone;

    assert(
        Number.isInteger(targetZone) && ZONES[targetZone],
        `Unknown stock naming zone: ${targetZone}`
    );

    const atCurrentSettlement =
        targetZone === state.zone &&
        !state.currentJourney &&
        Object.values(state.world?.settlements || {}).some(entry =>
            entry.locationId === state.currentLocationId &&
            entry.zone === state.zone
        );

    const prewarmingOnward = prewarmTargetZone(state) === targetZone;
    const preparingArrivalRegion =
        targetZone === state.zone &&
        !state.currentJourney &&
        !state.activeInstanceId &&
        Boolean(state.world?.zones?.[targetZone]?.regionMap?.entryNodeId);

    assert(
        atCurrentSettlement || prewarmingOnward || preparingArrivalRegion,
        'Stock naming requires an eligible regional preparation scene'
    );

    state.cosmeticStockNames ||= {};

    const entries = stockNamingEntries(state, targetZone);
    const saved =
        state.cosmeticStockNames[targetZone] || {};
    const missingEntries = entries.filter(
        entry => typeof saved[entry.key] !== 'string'
    );
    const expected = new Set(
        missingEntries.map(entry => entry.key)
    );
    const names = test.names;

    if (missingEntries.length === 0) {
        return {
            ok: true,
            created: false,
            action: 'apply',
            zone: targetZone,
            state
        };
    }

    assert(
        names && typeof names === 'object' && !Array.isArray(names),
        'Naming reply must be a JSON object of key: name pairs'
    );

    /*
     * Lenient key matching. The narrator reproduces keys from the request
     * template, which invites small drift: dropped ':standard' suffixes on
     * null-variant gear, casing/whitespace changes, stray extra keys.
     * Demanding byte-perfect reproduction fails entire batches; match
     * leniently instead, save every valid name, and let the existing
     * missing-keys check re-request only whatever is still missing on a
     * later turn. Unknown keys are ignored, never fatal.
     */
    const canonicalKey = key => String(key)
        .trim()
        .toLowerCase()
        .replace(/:standard$/, '');

    const expectedByCanonical = new Map(
        [...expected].map(key => [canonicalKey(key), key])
    );

    const invalidName = value =>
        typeof value !== 'string' ||
        value.trim().length < 3 ||
        value.trim().length > 60 ||
        /[<>\r\n]/.test(value) ||
        /\b(?:hp|stat|tier|price)\b/i.test(value) ||
        /\d/.test(value);

    const applied = {};
    const rejected = [];

    for (const [key, value] of Object.entries(names)) {
        const expectedKey = expectedByCanonical.get(canonicalKey(key));
        if (!expectedKey) continue;
        if (invalidName(value)) {
            rejected.push(expectedKey);
            continue;
        }
        applied[expectedKey] = value.trim();
    }

    if (Object.keys(applied).length === 0) {
        throw new Error(
            'Naming reply matched none of the requested stock keys' +
                (rejected.length
                    ? ` (rejected invalid names for: ${rejected.join(', ')})`
                    : '; re-emit the tag using the exact keys from the request template')
        );
    }

    state.cosmeticStockNames[targetZone] = {
        ...saved,
        ...applied
    };

    const zoneRecord = state.world?.zones?.[targetZone];
    const settlement = zoneRecord
        ? state.world?.settlements?.[zoneRecord.primarySettlementId]
        : null;

    if (zoneRecord && typeof applied['world:region_name'] === 'string') {
        zoneRecord.name = applied['world:region_name'];
        zoneRecord.nameSource = 'established';

        const flavorId = zoneRecord.flavor?.id;
        if (flavorId && state.world?.flavorHistory?.[flavorId]) {
            state.world.flavorHistory[flavorId].lastRegionName =
                zoneRecord.name;
        }
    }

    if (settlement && typeof applied['world:settlement_name'] === 'string') {
        settlement.label = applied['world:settlement_name'];
        settlement.nameEstablished = true;

        if (state.places?.[settlement.locationId]) {
            state.places[settlement.locationId].label = settlement.label;
        }
        if (zoneRecord?.regionMap?.nodes?.[settlement.locationId]) {
            zoneRecord.regionMap.nodes[settlement.locationId].label = settlement.label;
        }
        if (state.currentJourney?.destinationId === settlement.locationId) {
            state.currentJourney.destinationLabel = settlement.label;
        }
    }

    if (typeof applied['world:known_instance_name'] === 'string') {
        const instanceName = applied['world:known_instance_name'];
        const knownInstance = state.instances?.[`instance-z${targetZone}-known`];

        if (knownInstance && knownInstance.presentation?.established !== true) {
            knownInstance.label = instanceName;
            if (state.places?.[knownInstance.entranceId]) {
                state.places[knownInstance.entranceId].label = instanceName;
            }
            if (state.currentJourney?.destinationId === knownInstance.entranceId) {
                state.currentJourney.destinationLabel = instanceName;
            }
        }
    }

    if (Array.isArray(zoneRecord?.onwardOptions)) {
        let updatedOnward = false;
        zoneRecord.onwardOptions.forEach((option, index) => {
            const slot = index + 1;
            const regionKey = `onward:${slot}:region`;
            const settlementKey = `onward:${slot}:settlement`;
            if (typeof applied[regionKey] === 'string') {
                option.regionName = applied[regionKey];
                updatedOnward = true;
            }
            if (typeof applied[settlementKey] === 'string') {
                option.settlementName = applied[settlementKey];
                updatedOnward = true;
            }
        });

        if (
            updatedOnward &&
            targetZone === state.zone &&
            state.world?.zones?.[targetZone + 1]?.visited !== true
        ) {
            const chosen = zoneRecord.onwardOptions.find(
                entry => entry.id === zoneRecord.chosenOnwardId
            ) || zoneRecord.onwardOptions[0];
            if (chosen) {
                applyOnwardOptionToNextZone(state, targetZone, chosen);
            }
        }
    }

    return {
        ok: true,
        created: true,
        action: 'apply',
        zone: targetZone,
        state
    };
}

function resolveConsumableAction(test) {
    assert(test.action === 'use', `Unsupported consumable action: ${test.action}`);
    assert(test.state && typeof test.state === 'object', 'Consumable action requires state');

    const state = clone(test.state);
    state.crew ||= {};
    state.inventory ||= {};
    state.inventory.bagReserves ||= [];
    state.inventory.activeTradeListings ||= [];
    normalizeConsumableInventory(state.inventory);

    const definition = consumableDefinition(test.item);
    assert(definition, `Unknown consumable item: ${test.item}`);
    assert(
        state.encounter?.status !== 'active',
        'Outside-combat use is unavailable during an active fight; use a combat drink action'
    );

    const quantity = test.quantity === undefined ? 1 : int(test.quantity, 'quantity', 1);
    const entry = state.inventory.consumables.find(e => e.id === test.item);
    assert(entry && entry.quantity >= quantity, `Not enough ${test.item} in shared stock`);

    const itemName = entry.name || definition.name;
    const recipient = test.recipient || null;
    assert(
        recipient === null || recipient === 'qtik' || recipient === 'tansy',
        'Recipient must be qtik, tansy, or omitted for someone outside the crew'
    );

    let healing = 0;
    if (recipient) {
        assert(state.crew[recipient] && Number.isInteger(state.crew[recipient].hp), `Missing ${recipient} HP`);
        if (definition.heal) {
            const stats = derived(state.crew);
            const maxHp = recipient === 'qtik' ? stats.qtikMaxHp : stats.tansyMaxHp;
            const beforeHp = state.crew[recipient].hp;
            assert(beforeHp < maxHp, `${recipient === 'qtik' ? "Q'tik" : 'Tansy'} is already at full HP`);
            state.crew[recipient].hp = Math.min(maxHp, beforeHp + definition.heal * quantity);
            healing = state.crew[recipient].hp - beforeHp;
        }
    }

    entry.quantity -= quantity;
    if (entry.quantity === 0) {
        state.inventory.consumables = state.inventory.consumables.filter(other => other.id !== test.item);
    }

    return {
        ok: true,
        action: 'use',
        item: test.item,
        quantity,
        silverChanged: 0,
        itemName,
        recipient,
        healing,
        reason: test.reason || null,
        stockAfter: state.inventory.consumables.find(other => other.id === test.item)?.quantity || 0,
        state
    };
}

function resolveShadowDeckAction(test) {
    assert(
        test.state && typeof test.state === 'object',
        'Shadow deck action requires state'
    );

    const state = clone(test.state);

    state.crew ||= {};
    state.crew.weasels ||= {
        active: 0,
        max: 3 + Math.floor((state.crew.level || 1) / 2)
    };
    state.crew.shadows ||= {
        deck: [],
        active: []
    };

    state.crew.shadows.deck ||= [];
    state.crew.shadows.active ||= [];

    assert(
        Array.isArray(state.crew.shadows.deck),
        'Shadow deck must be an array'
    );

    assert(
        Array.isArray(state.crew.shadows.active),
        'Active shadows must be an array'
    );

    assert(
        [
            'record',
            'replace',
            'remove',
            'activate',
            'deactivate',
            'bind_imprints',
            'dismiss_imprints'
        ].includes(test.action),
        `Unsupported shadow deck action: ${test.action}`
    );

    const allowedTypes = [
        'archer',
        'mender',
        'hexer',
        'warder'
    ];

    const deck = state.crew.shadows.deck;
    const active = state.crew.shadows.active;
    const totalSlots = 3 + Math.floor((state.crew.level || 1) / 2);

    function validateShadow(shadow) {
        assert(
            shadow &&
            typeof shadow.id === 'string' &&
            shadow.id.length > 0,
            'Shadow requires a non-empty ID'
        );

        assert(
            allowedTypes.includes(shadow.type),
            `Unsupported shadow type: ${shadow.type}`
        );

        int(
            shadow.sourceMobLevel,
            'shadow.sourceMobLevel',
            1
        );

        return {
            ...shadow,
            shadowTier: shadowTierFromLevel(shadow.sourceMobLevel)
        };
    }

    function activeSlotCount() {
        return active.reduce(
            (total, shadow) => total + 3 * shadow.count,
            0
        );
    }

    if (['bind_imprints', 'dismiss_imprints'].includes(test.action)) {
        assert(
            !test.expectedEncounterId ||
            state.pendingShadowImprints?.encounterId === test.expectedEncounterId,
            'The available Shadow Imprints changed. Reopen the binding window.'
        );
    }

    if (test.action === 'dismiss_imprints') {
        state.pendingShadowImprints = null;
        return {
            ok: true,
            action: 'dismiss_imprints',
            state
        };
    }

    if (test.action === 'bind_imprints') {
        const pending = state.pendingShadowImprints;
        assert(
            pending && Array.isArray(pending.imprints) && pending.imprints.length > 0,
            'No pending shadow imprints available to bind'
        );
        assert(
            Array.isArray(test.shadowTypes) && test.shadowTypes.length > 0,
            'Select at least one shadow imprint to bind'
        );

        const bound = [];
        for (const type of [...new Set(test.shadowTypes)]) {
            const imprint = pending.imprints.find(entry => entry.type === type);
            assert(imprint, `Imprint ${type} is not available`);

            const existingIndex = deck.findIndex(entry => entry.type === type);
            const updated = validateShadow({
                id: existingIndex >= 0 ? deck[existingIndex].id : imprint.shadowId,
                type: imprint.type,
                sourceMobLevel: imprint.sourceMobLevel,
                capturedFrom: null
            });

            if (existingIndex >= 0) {
                deck[existingIndex] = updated;
                const activeEntry = active.find(entry => entry.id === updated.id);
                if (activeEntry) {
                    activeEntry.sourceMobLevel = updated.sourceMobLevel;
                    activeEntry.shadowTier = updated.shadowTier;
                    activeEntry.capturedFrom = updated.capturedFrom;
                }
            } else {
                deck.push(updated);
            }

            bound.push({
                ...imprint,
                shadowId: updated.id,
                shadowTier: updated.shadowTier
            });
        }

        state.pendingShadowImprints = null;

        return {
            ok: true,
            action: 'bind_imprints',
            zone: pending.zone,
            bound,
            state
        };
    }

    if (test.action === 'record') {
        assert(
            typeof test.shadowId === 'string' &&
            test.shadowId.length > 0,
            'Recording a shadow requires shadowId'
        );

        assert(
            allowedTypes.includes(test.shadowType),
            `Unsupported shadow type: ${test.shadowType}`
        );

        int(
            test.sourceMobLevel,
            'sourceMobLevel',
            1
        );

        assert(
            !deck.some(shadow => shadow.id === test.shadowId || shadow.type === test.shadowType),
            `Shadow ${test.shadowType} is already in the deck`
        );

        const shadow = validateShadow({
            id: test.shadowId,
            type: test.shadowType,
            sourceMobLevel: test.sourceMobLevel,
            capturedFrom: test.sourceMobName || null
        });

        deck.push(shadow);

        return {
            ok: true,
            action: 'record',
            shadow,
            state
        };
    }

    assert(
        typeof test.shadowId === 'string' &&
        test.shadowId.length > 0,
        `${test.action} requires shadowId`
    );

    const shadowIndex =
        deck.findIndex(shadow => shadow.id === test.shadowId);

    assert(
        shadowIndex >= 0,
        `Shadow ${test.shadowId} is not in the deck`
    );

    const shadow =
        validateShadow(deck[shadowIndex]);

    if (test.action === 'replace') {
        assert(
            allowedTypes.includes(test.shadowType),
            `Unsupported replacement type: ${test.shadowType}`
        );

        int(test.sourceMobLevel, 'sourceMobLevel', 1);

        const previous = deck[shadowIndex];

        const replacement = validateShadow({
            id: test.shadowId,
            type: test.shadowType,
            sourceMobLevel: test.sourceMobLevel,
            capturedFrom: test.sourceMobName || null
        });

        deck[shadowIndex] = replacement;

        const activeEntry = active.find(entry => entry.id === test.shadowId);
        if (activeEntry) {
            assert(
                activeEntry.type === replacement.type,
                'Cannot change an active shadow’s role in place; unfuse it first'
            );
            activeEntry.sourceMobLevel = replacement.sourceMobLevel;
            activeEntry.shadowTier = replacement.shadowTier;
            activeEntry.capturedFrom = replacement.capturedFrom;
        }

        return {
            ok: true,
            action: 'replace',
            previous,
            shadow: replacement,
            state
        };
    }

    if (test.action === 'remove') {
        assert(
            !active.some(entry => entry.id === test.shadowId),
            'Cannot remove an active shadow from the deck'
        );

        const [removed] = deck.splice(shadowIndex, 1);

        return {
            ok: true,
            action: 'remove',
            shadow: removed,
            state
        };
    }

    if (test.action === 'deactivate') {
        const activeIndex =
            active.findIndex(entry => entry.id === test.shadowId);

        assert(
            activeIndex >= 0,
            `Shadow ${test.shadowId} is not active`
        );

        const activeEntry = active[activeIndex];
        const removeCount = test.count === undefined
            ? (activeEntry.type === 'archer' ? 1 : activeEntry.count)
            : int(test.count, 'count', 1);

        assert(
            removeCount <= activeEntry.count,
            `Cannot unfuse ${removeCount} copies; only ${activeEntry.count} active`
        );

        const deactivated = clone(activeEntry);
        if (removeCount < activeEntry.count) {
            activeEntry.count -= removeCount;
        } else {
            active.splice(activeIndex, 1);
        }

        const slotsReleased = 3 * removeCount;
        const looseCapacity = Math.max(0, totalSlots - activeSlotCount());
        const beforeWeasels = Number(state.crew.weasels.active || 0);
        state.crew.weasels.active = Math.min(looseCapacity, beforeWeasels + slotsReleased);
        state.crew.weasels.max = totalSlots;

        return {
            ok: true,
            action: 'deactivate',
            shadow: deactivated,
            removedCount: removeCount,
            shadowSlotsReleased: slotsReleased,
            weaselsRefunded: state.crew.weasels.active - beforeWeasels,
            state
        };
    }

    const requestedCount =
        test.count === undefined
            ? 1
            : int(test.count, 'count', 1);

    if (shadow.type !== 'archer') {
        assert(
            requestedCount === 1,
            'Only Shadow-Skirmisher may have multiple active copies'
        );

        assert(
            !active.some(entry => entry.type === shadow.type),
            `Only one active ${SHADOW_TYPE_LABELS[shadow.type] || shadow.type} is allowed`
        );
    }

    const currentCount =
        active
            .filter(entry => entry.id === shadow.id)
            .reduce((total, entry) => total + entry.count, 0);

    const additionalCount =
        requestedCount - currentCount;

    assert(
        additionalCount > 0,
        `Shadow ${shadow.id} is already active at that count`
    );

    const occupiedBefore =
        Number(state.crew.weasels.active) +
        activeSlotCount();

    assert(
        occupiedBefore <= totalSlots,
        'Active summons exceed total summon slots'
    );

    const slotsNeeded = additionalCount * 3;
    const freeSlots = totalSlots - occupiedBefore;
    const weaselsToFuse = Math.max(0, slotsNeeded - freeSlots);

    assert(
        state.crew.weasels.active >= weaselsToFuse,
        `Not enough summon slots: need ${slotsNeeded}, ` +
        `have ${freeSlots} free and ` +
        `${state.crew.weasels.active} weasels available to fuse`
    );

    state.crew.weasels.active -= weaselsToFuse;
    state.crew.weasels.max = totalSlots;

    const activeEntry =
        active.find(entry => entry.id === shadow.id);

    if (activeEntry) {
        activeEntry.count += additionalCount;
    } else {
        active.push({
            ...shadow,
            count: requestedCount
        });
    }

    return {
        ok: true,
        action: 'activate',
        shadow,
        count: requestedCount,
        shadowSlotsUsed: slotsNeeded,
        weaselsFused: weaselsToFuse,
        activeShadowSlots: activeSlotCount(),
        looseWeaselCapacity: totalSlots - activeSlotCount(),
        state
    };
}

/*
 * The narrator reports disclosure only after describing the request to
 * the players. This publishes the already-locked quest; it does not roll
 * another opportunity or accept the offer.
 */
function resolveSocialWorkReveal(test) {
    assert(
        test.state && typeof test.state === 'object',
        'Social work reveal requires saved state'
    );

    const state = clone(test.state);
    const settlement = Object.values(
        state.world?.settlements || {}
    ).find(entry =>
        entry.locationId === state.currentLocationId &&
        entry.zone === state.zone
    );

    assert(
        settlement,
        'Work disclosure requires presence at a settlement'
    );

    const contact = state.socialOpportunities?.contacts?.[
        `${settlement.id}:${test.socialId}`
    ];

    if (contact?.result === 'rumor') {
        if (!contact.pendingRumor) {
            return {
                ok: true,
                created: false,
                action: 'reveal_work',
                socialId: contact.id,
                rumorId: contact.rumorId || null,
                state
            };
        }

        const rumor = contact.pendingRumor;
        state.places ||= {};
        state.leads ||= {};

        state.places[rumor.placeId] ||= {
            id: rumor.placeId,
            label: rumor.placeLabel,
            zone: rumor.zone,
            knownFrom: 'rumor',
            visited: false
        };

        state.leads[rumor.id] = {
            id: rumor.id,
            kind: 'rumor',
            templateId: rumor.templateId || null,
            delivery: rumor.delivery || null,
            label: `Local rumor · ${settlement.label}`,
            claim: rumor.claim,
            sourceId: contact.id,
            targetType: 'place',
            targetId: rumor.placeId,
            status: 'known'
        };

        ensureWorldRecords(state);
        recordCrewKnowledge(state, {
            id: `knowledge-testimony-${rumor.id}`,
            kind: 'testimony',
            knowledgeType: 'testimony',
            certainty: 'unverified_claim',
            summary: rumor.claim,
            source: { id: rumor.id, type: 'local' },
            learnedAtLocationId: state.currentLocationId,
            learnedAtZone: rumor.zone
        });

        contact.rumorId = rumor.id;
        delete contact.pendingRumor;

        const counter =
            state.socialOpportunities.settlements?.[settlement.id];

        if (counter?.pendingSocialId === contact.id) {
            counter.pendingSocialId = null;
        }

        return {
            ok: true,
            created: true,
            action: 'reveal_work',
            socialId: contact.id,
            rumorId: rumor.id,
            state
        };
    }

    assert(
        contact?.result === 'offer' && contact.questId,
        'This contact has no locked work offer to reveal here'
    );

    if (!contact.pendingQuest) {
        const existing = findQuestById(state, contact.questId);

        assert(
            existing,
            'Revealed social offer is missing from the journal'
        );

        return {
            ok: true,
            created: false,
            action: 'reveal_work',
            socialId: contact.id,
            questId: contact.questId,
            state
        };
    }

    const quest = contact.pendingQuest;

    assert(
        quest.id === contact.questId &&
        quest.status === 'offered' &&
        !findQuestById(state, quest.id),
        'Pending social offer does not match its contact'
    );

    saveQuestToJournal(state, quest);
    delete contact.pendingQuest;

    const counter =
        state.socialOpportunities.settlements?.[settlement.id];

    if (counter?.pendingSocialId === contact.id) {
        counter.pendingSocialId = null;
    }

    return {

        ok: true,
        created: true,
        action: 'reveal_work',
        socialId: contact.id,
        questId: quest.id,
        state
    };
}

/*
 * A contact is established by the conversation, not generated as an NPC
 * roster on settlement arrival. The assistant reports an inquiry after
 * narrating the first conversational beat. Its stable socialId must be
 * reused for that same contact; repeats never roll again.
 *
 * This operation only works at a saved settlement. The two-offer limit
 * applies to this social channel, not to rumors or combat breadcrumbs.
 */
function resolveSocialWorkOpportunity(test) {
    assert(
        test.state && typeof test.state === 'object',
        'Social opportunity requires saved state'
    );

    const state = clone(test.state);

    assert(
        typeof test.socialId === 'string' &&
        /^[A-Za-z0-9._:-]{1,80}$/.test(test.socialId),
        'Social opportunity needs a stable contact ID'
    );

    assert(
        !['active', 'spotted'].includes(state.encounter?.status) &&
        !state.currentJourney,
        'Finish travel or resolve the encounter before asking locally'
    );

    const settlement = Object.values(
        state.world?.settlements || {}
    ).find(entry => entry.locationId === state.currentLocationId);

    assert(
        settlement && settlement.zone === state.zone,
        'Social work inquiry requires presence at its settlement'
    );

    state.socialOpportunities ||= {
        contacts: {},
        settlements: {}
    };
    const contacts = state.socialOpportunities.contacts;
    const counters = state.socialOpportunities.settlements;

    // A name such as "innkeeper" may recur in another settlement.
    // Scope its saved identity without changing the GM's local ID.
    const contactKey = `${settlement.id}:${test.socialId}`;
    const existingContact = contacts[contactKey];

    if (existingContact) {
        return {
            ok: true,
            created: false,
            action: 'check_work',
            socialId: test.socialId,
            outcome: existingContact.result,
            questId: existingContact.questId || null,
            state
        };
    }

    const counter = counters[settlement.id] ||= {
        checks: 0,
        offers: 0
    };

    /*
     * A saved offer waits for disclosure. Do not roll another merely
     * because the conversation takes another reply.
     */
    const pendingContactRecord = counter.pendingSocialId
        ? contacts[`${settlement.id}:${counter.pendingSocialId}`]
        : null;

    assert(
        !pendingContactRecord?.pendingQuest &&
        !pendingContactRecord?.pendingRumor,
        'This settlement already has an unpublished opportunity'
    );

    /*
     * Settlements provide social RP and occasional information.
     * They no longer roll unsolicited contracts behind conversations.
     * Organic GM proposals and the regional MSQ remain independent.
     *
     * Preserve the check_work/reveal_work protocol for rumors and
     * previously saved pending contracts. New checks create no quests.
     * Stable contact IDs prevent swipes from rerolling opportunities.
     */
    const chance = 5;
    const value = roll(state, chance);
    const picked = value === 1
        ? pickZoneRumor(state, 'settlement')
        : null;

    const contact = {
        id: test.socialId,
        settlementId: settlement.id,
        locationId: settlement.locationId,
        zone: state.zone,
        roll: value,
        sides: chance,
        result: 'no_work',
        questSeed: null,
        questSeedConsumed: false,
        questId: null
    };

    contacts[contactKey] = contact;
    counter.checks++;

    if (picked) {
        const { template, delivery } = picked;
        const leadId = `rumor-${settlement.id}-${contact.id}`;
        const { placeId, placeLabel } = createRumorLeadTarget(
            state,
            template,
            contact.id
        );

        contact.result = 'rumor';
        contact.pendingRumor = {
            id: leadId,
            templateId: template.id,
            delivery,
            placeId,
            placeLabel,
            claim: template.claim,
            zone: state.zone
        };

        counter.pendingSocialId = contact.id;

        return {
            ok: true,
            created: true,
            action: 'check_work',
            socialId: contact.id,
            outcome: 'rumor',
            rumor: clone(contact.pendingRumor),
            questId: null,
            state
        };
    }

    return {
        ok: true,
        created: true,
        action: 'check_work',
        socialId: contact.id,
        outcome: 'no_work',
        questId: null,
        state
    };
}

/*
 * Grounded Aethermoor NPC characterization pools.
 * Two orthogonal axes so any cross is coherent: Posture owns warmth and
 * talkativeness (how much they engage); Outlook owns their mental slant
 * (what they care about), which works at any word count. Wrinkles stay
 * rare and purely conversational.
 */
const NPC_STANCES = [
    'brisk and all-business — polite enough, keeps exchanges short and focused on the matter at hand',
    'curt and impatient — economical with words, easily irritated by dawdling or small talk',
    'guarded and stiff — watchful around outsiders; gives narrow, careful answers until trust is earned',
    'unbothered and deadpan — hard to rattle; responds with dry, understated humor',
    'easygoing and neighborly — relaxed and welcoming in an ordinary, grounded way',
    'talkative and gossipy — happy to chat, volunteer local opinions, and fish for news',
    'smooth and opportunistic — affable on the surface while steering talk toward a tip, deal, or angle',
    'deferential and conflict-averse — cautious around armed Immortals; agrees quickly to avoid friction',
    'gruff and blunt — rough-spoken and unsentimental, though fair enough if treated straight',
    'weary and distracted — stretched thin by their current workload; answers while half-focused elsewhere',
    'nosy and inquisitive — sizes the crew up and asks pointed questions about where they have been',
    'mildly resentful — cool and dry toward Immortal wealth or antics; slow to offer extra favors',
    'fussy and particular — insistent on proper procedure, etiquette, or doing things in order',
    'quietly self-important — subtly talks up their role, connections, or local standing',
    'earnest and literal-minded — straightforward, takes things at face value, no subtext',
    'skeptical and hard to impress — squints at big claims; expects people to exaggerate',
    'warm and hospitable — genuinely attentive to small courtesies and creature comforts',
    'cautious and hedging — non-committal; avoids taking hard sides or making promises'
];

const NPC_TEMPERAMENTS = [
    'pragmatic realist — cares about what works today, not grand theories',
    'cynical about authority — assumes local leaders, factions, or bigshots act out of self-interest',
    'proud of their craft — judges people by competence, upkeep, and practical skill',
    'thrift- and value-minded — attentive to costs, wear-and-tear, and fair return',
    'risk-averse and safety-conscious — focused on staying out of unnecessary danger',
    'attached to local tradition — cares about how things have always been done here',
    'sharp-eyed for practical details — notices gear condition, road mud, or small inconsistencies',
    'status- and reputation-aware — pays attention to who carries weight in the region',
    'protective of the local community — prioritizes local stability over outsider agendas',
    'self-reliant — respects people who handle their own problems without complaining',
    'opinionated about local affairs — has a clear take on how the settlement or region is being run',
    'focused on the region’s current tension — views everyday problems through the lens of the active regional pressure',
    'grounded in daily logistics — focused on weather, supplies, routes, and basic upkeep',
    'street-smart and calculating — always weighing the give-and-take in an interaction',
    'world-weary — has seen enough trouble that very little surprises them',
    'curious about the wider road — interested in how conditions compare beyond this area'
];

function socialWrinkleFromRoll(wrinkleRoll) {
    if (wrinkleRoll <= 82) return { id: 'none', text: null };
    if (wrinkleRoll <= 89) {
        return {
            id: 'unreliable_assumption',
            text: 'holds a plausible wrong assumption about a local detail or incident (surface only if relevant; do not correct them in narration or footnotes)'
        };
    }
    if (wrinkleRoll <= 95) {
        return {
            id: 'minor_bias',
            text: 'nursing a petty grudge or bias toward a local faction, rival trade, or Immortal habit that colors their account'
        };
    }
    return {
        id: 'mild_pressure',
        text: 'quietly stressed by an ordinary personal or workday squeeze that makes them defensive or evasive if pressed'
    };
}

/*
 * Composed NPC/player name pool. Onsets + gendered tails produce a large
 * deterministic name space per world seed, deliberately avoiding the
 * common LLM fantasy-name attractors (Bram, Alder, Vex, Kael, etc.).
 */
const NAME_ONSETS = [
    'Bal', 'Brek', 'Cad', 'Dorv', 'Falt', 'Fenn', 'Gar', 'Grum',
    'Hal', 'Hil', 'Iv', 'Jek', 'Jor', 'Kel', 'Kren', 'Lud',
    'Lor', 'Mar', 'Miv', 'Nes', 'Nord', 'Orv', 'Osk', 'Pell',
    'Prav', 'Quin', 'Rask', 'Ril', 'Skar', 'Sor', 'Tarn', 'Tov',
    'Ulv', 'Vash', 'Vess', 'Wend', 'Wren', 'Yor', 'Zeb', 'Drov',
    'Fal', 'Gren', 'Hoss', 'Kor', 'Lem', 'Nul', 'Rov', 'Sil'
];

const NAME_TAILS_MASC = [
    'an', 'ek', 'in', 'os', 'ur', 'it', 'om', 'und',
    'ard', 'esk', 'olt', 'im', 'arn', 'vik', 'mund', 'rik',
    'stan', 'vald', 'wik', 'bert', 'or', 'ak', 'el', 'un'
];

const NAME_TAILS_FEM = [
    'a', 'ia', 'ena', 'ette', 'ika', 'ola', 'une', 'issa',
    'ara', 'ella', 'ine', 'ora', 'yna', 'alda', 'etta', 'ida',
    'onna', 'isa', 'ith', 'ola', 'ira', 'oma', 'ula', 'yra'
];

const BANNED_NAME_SUBSTRINGS = [
    'damn', 'hell', 'shit', 'fuck', 'cunt', 'rape', 'nigg',
    'fag', 'kkk', 'anal', 'crap', 'turd', 'piss', 'slut', 'twat'
];

function composeName(state, index) {
    const seed = state.world.seed;
    const onset =
        NAME_ONSETS[
            worldHash(`${seed}:name-onset:${index}`) % NAME_ONSETS.length
        ];
    const mascTail =
        NAME_TAILS_MASC[
            worldHash(`${seed}:name-masc:${index}`) % NAME_TAILS_MASC.length
        ];
    const femTail =
        NAME_TAILS_FEM[
            worldHash(`${seed}:name-fem:${index}`) % NAME_TAILS_FEM.length
        ];

    return {
        index,
        masc: onset + mascTail,
        fem: onset + femTail
    };
}

/*
 * Deterministically deal the next `count` unused name rows. Deals are a
 * pure function of (world.seed, usedNames), so swiping a turn never
 * churns the ledger. The 6-row deal is stable across turns until the
 * extension burns names that appeared in an assistant reply.
 */
function dealNameLedger(state, count = 6) {
    const used = new Set(state.world?.usedNames || []);
    const rows = [];
    const spaceSize = NAME_ONSETS.length * NAME_TAILS_MASC.length;

    for (let index = 0; rows.length < count && index < spaceSize * 4; index++) {
        const name = composeName(state, index);
        const lowMasc = name.masc.toLowerCase();
        const lowFem = name.fem.toLowerCase();

        if (
            BANNED_NAME_SUBSTRINGS.some(
                banned => lowMasc.includes(banned) || lowFem.includes(banned)
            )
        ) {
            continue;
        }
        if (used.has(name.masc) || used.has(name.fem)) continue;
        rows.push(name);
        used.add(name.masc);
        used.add(name.fem);

    }
    return rows;
}

function buildSocialProfile(stanceIndex, temperamentIndex, wrinkleRoll) {
    const wrinkle = socialWrinkleFromRoll(wrinkleRoll);
    return {
        stanceRoll: stanceIndex + 1,
        stance: NPC_STANCES[stanceIndex],
        temperamentRoll: temperamentIndex + 1,
        temperament: NPC_TEMPERAMENTS[temperamentIndex],
        wrinkleRoll,
        wrinkleId: wrinkle.id,
        wrinkle: wrinkle.text
    };
}

/*
 * Grounded 21st-century VRMMO player seed pools.
 * Four orthogonal axes (setup, gamer mindset, social stance toward the
 * crew, handle style) with no scripted props, so every field can cross
 * freely and the GM must ground the scene in the actual region, terrain,
 * settlement, or crew rather than reciting a canned activity.
 */
const IMMORTAL_GROUP_POSTURES = [
    'Solo player',
    'Solo player taking a brief pause or checking something',
    'Matched duo — two players on the same wavelength',
    'Contrasting duo — two friends with opposite energy (one locked-in, one laid-back, or similar)',
    'Veteran and newer-player duo',
    'Small party of three'
];

const IMMORTAL_HANDLE_STYLES = [
    'earnest high-fantasy or mythic name (fun contrast if they talk like a normal modern gamer)',
    '“name was taken” dark-fantasy or anime clone — modified spelling, extra letters, phonetic swaps, xX bookends, or trailing numbers',
    'pun on a class, combat role, or common MMO trope',
    'two-word PascalCase compound of two unrelated everyday modern words',
    'ironic 21st-century food item, household appliance, or mundane phrase as a gamer tag',
    'short sharp 1-word esports/FPS-style tag (4–6 letters, no underscores)',
    'casual modern first name or nickname plus lucky numbers or a birth year',
    'gamer tag with a stream, region, or clan suffix (_TV, _LIVE, _NA, _EU, Plays)',
    'minimalist lowercase one-word aesthetic handle',
    'playful animal, mascot, or modern hobby reference formatted as a username'
];

const IMMORTAL_MINDSETS = [
    'casual sightseer/explorer — here for scenery, atmosphere, or wandering off-road',
    'focused progression grinder — locked in on leveling pace, clearing, or route efficiency',
    'silver-focused trader/hustler — treats drops, salvage, and time through a strict profit or RMT lens',
    'after-work decompressor — logged in to chill and unwind at an unhurried pace',
    'build experimenter/theorycrafter — interested in mechanics, skill synergies, or testing setups',
    'completionist/secret-hunter — poking around for off-map sites, achievements, or hidden leads',
    'jaded MMO veteran — unbothered; treats local dangers as routine game mechanics',
    'green/out-of-their-depth newcomer — still figuring things out or misjudging the area',
    'overconfident thrill-seeker — pushing their luck in rough territory for the challenge',
    'cautious prepper — double-checking routes, supplies, and risk before committing',
    'fashion/aesthetic collector — cares more about cool-looking kit, cosmetics, or curios than raw stats',
    'roleplay-leaning immersionist — enjoys leaning into the fantasy setting, earnestly or half-jokingly',
    'story/lore quester — following the region’s main tension or investigating local leads',
    'opportunistic scavenger — looking for low-risk caches, leftovers, or easy pickups',
    'high-tempo competitor — treats everything like a race, parse, or speedrun',
    'map-blind improviser — winging it without a plan and seeing where the road goes'
];

const IMMORTAL_SOCIAL_STANCES = [
    'in transit/passing by — at most a quick nod or one-line passing remark unless the crew stops them',
    'occupied with their own thing — will not initiate unless the crew speaks first',
    'easygoing and approachable — open to casual voice banter if paths cross',
    'friendly and outgoing — speaks up first with a greeting, remark, or question',
    'transactional/info-swapping — initiates to trade a quick practical question or check what lies along the route',
    'looking for backup — sizing up a local threat or problem they would rather tackle with extra hands',
    'brisk and focused — keeps any interaction brief to get back to their goal',
    'territorial/guarded — protective of their current spot, find, or farming stretch; wary of competition',
    'wrapped up in their own banter — mid-conversation or distracted; reacts offhandedly if approached',
    'lingering/killing time — unhurried and quick to chat with anyone interesting who walks by'
];

function buildImmortalProfile(setupIndex, mindsetIndex, stanceIndex, handleIndex) {
    return {
        actorType: 'immortal',
        postureRoll: setupIndex + 1,
        groupPosture: IMMORTAL_GROUP_POSTURES[setupIndex],
        handleRoll: handleIndex + 1,
        handleStyle: IMMORTAL_HANDLE_STYLES[handleIndex],
        mindsetRoll: mindsetIndex + 1,
        mindset: IMMORTAL_MINDSETS[mindsetIndex],
        socialStanceRoll: stanceIndex + 1,
        socialStance: IMMORTAL_SOCIAL_STANCES[stanceIndex]
    };
}

/*
 * Stateless, deterministic per-turn profiles for newly named NPCs and
 * optional unseeded Immortal cameos. Keyed to world.seed and saved
 * user-message position so swiping or regenerating the same turn locks
 * the same profiles without advancing campaign RNG.
 */
function statelessTurnNpcProfiles(state, userPosition) {
    const worldSeed = state?.world?.seed || state?.rngState || 1;
    const baseKey = `${worldSeed}:npc-profiles:${userPosition}`;

    const stance1 = worldHash(`${baseKey}:1:stance`) % NPC_STANCES.length;
    const temp1 = worldHash(`${baseKey}:1:temp`) % NPC_TEMPERAMENTS.length;
    const wrinkle1 = 1 + (worldHash(`${baseKey}:1:wrinkle`) % 100);

    let stance2 = worldHash(`${baseKey}:2:stance`) % NPC_STANCES.length;
    if (stance2 === stance1) stance2 = (stance2 + 1) % NPC_STANCES.length;

    let temp2 = worldHash(`${baseKey}:2:temp`) % NPC_TEMPERAMENTS.length;
    if (temp2 === temp1) temp2 = (temp2 + 1) % NPC_TEMPERAMENTS.length;

    const wrinkle2 = 1 + (worldHash(`${baseKey}:2:wrinkle`) % 100);

    return [
        buildSocialProfile(stance1, temp1, wrinkle1),
        buildSocialProfile(stance2, temp2, wrinkle2)
    ];
}

function statelessTurnImmortalProfile(state, userPosition) {
    const worldSeed = state?.world?.seed || state?.rngState || 1;
    const baseKey = `${worldSeed}:immortal-profile:${userPosition}`;

    const setupIndex = worldHash(`${baseKey}:setup`) % IMMORTAL_GROUP_POSTURES.length;
    const mindsetIndex = worldHash(`${baseKey}:mindset`) % IMMORTAL_MINDSETS.length;
    const stanceIndex = worldHash(`${baseKey}:stance`) % IMMORTAL_SOCIAL_STANCES.length;
    const handleIndex = worldHash(`${baseKey}:handle`) % IMMORTAL_HANDLE_STYLES.length;

    return buildImmortalProfile(setupIndex, mindsetIndex, stanceIndex, handleIndex);
}

/*
 * Used by overland travel and trail-sign social_opportunity rolls so a
 * road encounter's locked profile persists on the saved travel step.
 * Splits 50/50 between a local <NPC> traveler and player(s).
 * Older saved seeds retain their original locked results.
 */
function resolveSocialSeed(test) {
    assert(
        test.state && typeof test.state === 'object',
        'social seed requires state'
    );
    assert(
        typeof test.socialId === 'string' &&
        test.socialId.trim().length > 0,
        'social seed requires socialId'
    );

    const state = clone(test.state);
    state.socialSeeds ||= {};

    assert(
        state.socialSeeds &&
        typeof state.socialSeeds === 'object' &&
        !Array.isArray(state.socialSeeds),
        'state.socialSeeds must be an object'
    );

    const id = test.socialId.trim();
    const existing = state.socialSeeds[id];

    if (existing) {
        return {
            ok: true,
            created: false,
            socialId: id,
            seed: clone(existing),
            state
        };
    }

    const isImmortal = test.actorType
        ? test.actorType === 'immortal'
        : roll(state, 2) === 1;

    let seed;

    if (isImmortal) {
        const setupIndex = roll(state, IMMORTAL_GROUP_POSTURES.length) - 1;

        let mindsetIndex = roll(state, IMMORTAL_MINDSETS.length) - 1;
        if (mindsetIndex === state.lastImmortalMindsetIndex) {
            mindsetIndex = (mindsetIndex + 1) % IMMORTAL_MINDSETS.length;
        }
        state.lastImmortalMindsetIndex = mindsetIndex;

        let stanceIndex = roll(state, IMMORTAL_SOCIAL_STANCES.length) - 1;
        if (stanceIndex === state.lastImmortalStanceIndex) {
            stanceIndex = (stanceIndex + 1) % IMMORTAL_SOCIAL_STANCES.length;
        }
        state.lastImmortalStanceIndex = stanceIndex;

        let handleIndex = roll(state, IMMORTAL_HANDLE_STYLES.length) - 1;
        if (handleIndex === state.lastImmortalHandleIndex) {
            handleIndex = (handleIndex + 1) % IMMORTAL_HANDLE_STYLES.length;
        }
        state.lastImmortalHandleIndex = handleIndex;

        seed = {
            socialId: id,
            ...buildImmortalProfile(setupIndex, mindsetIndex, stanceIndex, handleIndex)
        };
    } else {
        const stanceIndex = roll(state, NPC_STANCES.length) - 1;
        const temperamentIndex = roll(state, NPC_TEMPERAMENTS.length) - 1;
        const wrinkleRoll = roll(state, 100);

        seed = {
            socialId: id,
            actorType: 'npc',
            ...buildSocialProfile(stanceIndex, temperamentIndex, wrinkleRoll)
        };
    }

    state.socialSeeds[id] = seed;

    return {
        ok: true,
        created: true,
        socialId: id,
        seed: clone(seed),
        state
    };
}

/*
 * The narrator may request a fight when a fictional complication needs
 * real opponents. This is deliberately narrower than unrestricted spawn:
 *
 * - The narrator chooses only normal_pack or elite.
 * - The engine chooses roster, level, passive, rewards, and RNG.
 * - The request is valid only in a free overland or settlement scene.
 * - Instances are excluded until their room-content contract supports
 *   narrator-created complications.
 * - One assistant message can create at most one saved encounter.
 *
 * The request itself does not create a quest, loot objective, reward, or
 * narrative premise. It only creates a spotted encounter for the player
 * to engage or avoid.
 */
function resolveNarrativeEncounterRequest(test) {
    assert(
        test.state && typeof test.state === 'object',
        'Narrative encounter request requires saved state'
    );

    assert(
        typeof test.socialId === 'string' &&
        /^work-[0-9]+-[a-z0-9]+$/.test(test.socialId),
        'Narrative encounter request requires an engine-issued message reference'
    );

    assert(
        ['normal_pack', 'elite'].includes(test.encounterType),
        'Narrative encounter request supports only normal_pack or elite'
    );

    const state = clone(test.state);

    state.narrativeEncounterRequests ||= {};

    const previous =
        state.narrativeEncounterRequests[test.socialId];

    if (previous) {
        assert(
            previous.encounterType === test.encounterType,
            'Narrative request ID was reused for another encounter type'
        );

        return {
            ok: true,
            created: false,
            action: 'request_encounter',
            request: clone(previous),
            state
        };
    }

    assert(
        !state.currentJourney,
        'Narrative encounter requests are unavailable during travel'
    );

    assert(
        !state.activeInstanceId,
        'Narrative encounter requests are unavailable inside instances'
    );

    const sameSlotSwipe = Boolean(
        Number.isInteger(test.replySlot) &&
        state.encounter?.status === 'spotted' &&
        state.encounter.turn === 0 &&
        state.encounter.narrativeReplySlot === test.replySlot
    );

    if (sameSlotSwipe) {
        if (state.encounter.narrativeRequestId) {
            delete state.narrativeEncounterRequests[state.encounter.narrativeRequestId];
        }
        state.encounter = null;
    }

    assert(
        !['active', 'spotted'].includes(state.encounter?.status),
        'Resolve or avoid the current encounter first'
    );

    assert(
        state.currentLocationId &&
        state.currentPosition,
        'Narrative encounter request requires a saved current location'
    );

    const encounterId =
        `narrative-${test.socialId}`;

    const spawned = spawnEncounter({
        state,
        zone: state.zone,
        encounterType: test.encounterType,
        encounterId
    });

    const nextState = spawned.state;
    const encounter = nextState.encounter;

    assert(
        encounter.id === encounterId &&
        encounter.status === 'spotted',
        'Narrative encounter did not enter the spotted state'
    );

    encounter.narrativeRequestId = test.socialId;
    encounter.narrativeRequestType = test.encounterType;
    if (Number.isInteger(test.replySlot)) {
        encounter.narrativeReplySlot = test.replySlot;
    }
    if (Number.isInteger(test.swipeId)) {
        encounter.narrativeSwipeId = test.swipeId;
    }

    const request = {
        id: test.socialId,
        encounterId: encounter.id,
        encounterType: encounter.type,
        zone: state.zone,
        locationId: state.currentLocationId,
        position: clone(
            state.currentPosition ||
            { nodeId: state.currentLocationId }
        )
    };

    nextState.narrativeEncounterRequests[test.socialId] =
        clone(request);

    return {
        ok: true,
        created: true,
        action: 'request_encounter',
        request,
        encounter: clone(encounter),
        state: nextState
    };
}

/*
 * Out-of-character location sync for fiction desyncs (Debug tool).
 * Snaps the crew cleanly to a known current-zone place without rolling
 * travel events or injecting travel narration, while still running
 * arrival quest gates (e.g. approach, deliveryReady, rescue return).
 */
function canSyncLocation(state, destinationId) {
    const map = state.world?.zones?.[state.zone]?.regionMap;
    const node = map?.nodes?.[destinationId];
    const place = state.places?.[destinationId];

    if (place && place.zone !== state.zone) return false;
    if (!node) return Boolean(place) || Object.values(
        state.world?.settlements || {}
    ).some(entry =>
        entry.zone === state.zone &&
        entry.locationId === destinationId
    );

    if (node.kind === 'settlement' || node.explored) return true;

    // Never silently consume a wilderness Elite through debug travel.
    if (node.seededEvent === 'outdoor_elite') return false;

    if (node.instanceId && state.instances?.[node.instanceId]) {
        return true;
    }

    const questDestination = (state.quests?.accepted || []).some(
        quest => quest?.status === 'in_progress' &&
            quest.destinationId === destinationId
    );

    const rumorDestination = Object.values(state.leads || {}).some(
        lead => lead?.kind === 'rumor' &&
            lead.status === 'known' &&
            lead.targetType === 'place' &&
            lead.targetId === destinationId
    );

    return questDestination || rumorDestination;
}

function resolveSyncLocation(test) {
    assert(
        test.state && typeof test.state === 'object',
        'Location sync requires saved state'
    );

    assert(
        typeof test.destinationId === 'string' &&
        test.destinationId.length > 0,
        'Location sync requires a destinationId'
    );

    let state = clone(test.state);

    assert(
        !state.activeInstanceId,
        'Leave the instance before syncing location'
    );
    assert(
        !['active', 'spotted'].includes(state.encounter?.status),
        'Resolve or avoid the current encounter before syncing location'
    );

    const settlement = Object.values(state.world?.settlements || {}).find(
        entry => entry.locationId === test.destinationId
    );
    const place = state.places?.[test.destinationId] || null;

    assert(
        place || settlement,
        `Unknown destination: ${test.destinationId}`
    );

    const destinationZone = settlement?.zone ?? place.zone;
    assert(
        destinationZone === state.zone,
        'Location sync only supports destinations in the current zone'
    );

    assert(
        canSyncLocation(state, test.destinationId),
        'Explore this location normally first so its discovery is not lost.'
    );

    const alreadyHere =
        state.currentLocationId === test.destinationId &&
        !state.currentJourney &&
        state.currentPosition?.nodeId === test.destinationId;

    assert(!alreadyHere, 'The crew is already at that location');

        state.currentJourney = null;
        delete state.curioBriefedForVisit;

    const outcome = {
        ok: true,
        created: true,
        action: 'sync_location',
        destinationId: test.destinationId,
        destinationLabel: place?.label || settlement?.label || test.destinationId
    };
    state = applyArrivalLocation(state, test.destinationId, outcome);

    const regionMap = state.world?.zones?.[state.zone]?.regionMap;
    if (regionMap?.enRoute === true) {
        completeEnRouteLandfall(state, savedZoneRecord(state, state.zone));
    }
    if (regionMap?.nodes?.[test.destinationId]) {
        regionMap.nodes[test.destinationId].explored = true;
    }

    for (const arrivalQuest of questsForArrival(state, test.destinationId)) {
        state = completeQuestArrivalGate(state, outcome, arrivalQuest.id);
    }

    return {
        ...outcome,
        state
    };
}

/*
 * Cosmetic GM-authored title and objective for an offered or accepted quest.
 * Checks both the quest journal and any unpublished social pendingQuest so
 * labels emitted on the same reply as a settlement offer land cleanly.
 */
function resolveQuestLabel(test) {
    assert(
        test.state && typeof test.state === 'object',
        'Quest label update requires saved state'
    );
    assert(
        typeof test.questId === 'string' && test.questId.length > 0,
        'Quest label update requires questId'
    );

    const state = clone(test.state);
    ensureQuestJournal(state);

    let quest = findQuestById(state, test.questId);
    if (!quest) {
        for (const contact of Object.values(state.socialOpportunities?.contacts || {})) {
            if (contact?.pendingQuest?.id === test.questId) {
                quest = contact.pendingQuest;
                break;
            }
        }
    }

    assert(quest, `Unknown quest for label update: ${test.questId}`);

    const sameSlotSwipe =
        Number.isInteger(test.replySlot) &&
        quest.labelEstablishedAtSlot === test.replySlot;

    if (quest.labelEstablished === true && !sameSlotSwipe) {
        return {
            ok: true,
            created: false,
            action: 'quest_label',
            questId: quest.id,
            state
        };
    }

    const input = test.label;
    assert(
        input && typeof input === 'object' && !Array.isArray(input),
        'Quest label requires a JSON object with title and/or objective'
    );

    const cleanField = (val, maxLen, { rejectOverlong = false } = {}) => {
        if (typeof val !== 'string') return null;
        const cleaned = val
            .replace(/[\r\n]+/g, ' ')
            .replace(/[<>]/g, '')
            .replace(/\s{2,}/g, ' ')
            .trim();
        if (cleaned.length < 3) return null;
        // Slicing an objective produces a broken sentence in the quest
        // window. Refuse it and keep the engine's short objective instead.
        if (rejectOverlong && cleaned.length > maxLen) return null;
        return cleaned.slice(0, maxLen);
    };

    const nextTitle = cleanField(input.title, 80);
    const nextObjective = cleanField(input.objective, 120, { rejectOverlong: true });

    if (!nextTitle && !nextObjective) {
        return {
            ok: true,
            created: false,
            action: 'quest_label',
            questId: quest.id,
            state
        };
    }

    if (
        sameSlotSwipe &&
        (!nextTitle || nextTitle === quest.title) &&
        (!nextObjective || nextObjective === quest.currentGate?.objective)
    ) {
        return {
            ok: true,
            created: false,
            action: 'quest_label',
            questId: quest.id,
            state
        };
    }

    if (nextTitle) quest.title = nextTitle;
    if (nextObjective) {
        if (quest.currentGate) quest.currentGate.objective = nextObjective;
        const gateEntry = (quest.gatesData || []).find(
            g => g.step === (quest.currentGate?.step || 1)
        );
        if (gateEntry) gateEntry.objective = nextObjective;
    }

    quest.labelEstablished = true;
    if (Number.isInteger(test.replySlot)) {
        quest.labelEstablishedAtSlot = test.replySlot;
    }

    return {
        ok: true,
        created: true,
        action: 'quest_label',
        questId: quest.id,
        title: quest.title,
        objective: quest.currentGate?.objective || null,
        state
    };
}

function resolveBatch(args) {
    assert(
        Array.isArray(args.cases) &&
        args.cases.length > 0,
        'Batch mode requires a non-empty cases array'
    );

    const results = [];
    for (let index = 0; index < args.cases.length; index++) {
        const test = args.cases[index];
        const name = test.name || `case_${index + 1}`;

        try {
            assert(
                test && typeof test === 'object',
                `${name}: case must be an object`
            );

            let result;

            switch (test.kind) {
                case 'gear':
                    assert(
                        test.action === 'equip',
                        `${name}: unsupported gear action '${test.action}'`
                    );
                    result = equipBagItem(test.state, test.itemIndex, test.targetSlot ?? null);
                    break;

                case 'currency':
                    result = resolveCurrencyAction(test);
                    break;
                case 'supplies':
                    result = resolveSuppliesAction(test);
                    break;
                case 'consumable':
                    result = resolveConsumableAction(test);
                    break;
                case 'curio':
                    result = resolveCurioAction(test);
                    break;
                case 'herbalist':
                    result = resolveHerbalistAction(test);
                    break;
                case 'inn':
                    result = resolveInnAction(test);
                    break;
                case 'stock_names':
                    result = resolveStockNames(test);
                    break;
                case 'zone_spine':
                    result = resolveZoneSpine(test);
                    break;
                case 'regional_identity':
                    result = resolveRegionalIdentity(test);
                    break;
                case 'msq':
                    result = resolveMsqAction(test);
                    break;
                case 'world':
                    result = resolveWorldAction(test);
                    break;
            case 'vendor':
                result = resolveVendorAction(test);
                break;

            case 'shadows':
                result = resolveShadowDeckAction(test);
                break;
                case 'trade':
                    result = resolveTradeAction(test);
                    break;
                case 'spawn':
                    result = spawnEncounter(test);
                    break;
                case 'encounter_request':
                    result = resolveNarrativeEncounterRequest(test);
                    break;
                case 'travel':
                    result = resolveTravelStep(test);
                    break;
                case 'sync_location':
                    result = resolveSyncLocation(test);
                    break;
                case 'instance':
                    result = test.action === 'theme'
                        ? resolveInstanceTheme(test)
                        : test.action === 'open_chest'
                            ? resolveInstanceChestOpen(test)
                            : resolveInstanceAction(test);
                    break;
                case 'quest_event':
                    result = resolveQuestEvent(test);
                    break;
                case 'foe_names':
                    result = resolveFoeNames(test);
                    break;
                case 'quest_label':
                    result = resolveQuestLabel(test);
                    break;
                case 'quest_reveal_terminal': {
                    const state = clone(test.state);
                    assert(
                        typeof test.questId === 'string' && test.questId.length > 0,
                        'Quest threat reveal requires a questId'
                    );
                    const quest = findQuestById(state, test.questId);
                    assert(quest?.status === 'in_progress', 'Quest threat requires an in-progress quest');
                    assert(
                        quest.currentGate?.mode === 'combat_twist_showdown',
                        'The current quest gate does not require a combat showdown'
                    );
                    assert(
                        quest.terminalThreat && quest.terminalThreat.resolved !== true,
                        'Quest terminal threat is already resolved'
                    );
                    assert(
                        state.currentLocationId === quest.destinationId,
                        'The crew must reach the quest destination first'
                    );
                    assert(
                        !state.encounter ||
                        ['cleared', 'fled', 'dead'].includes(state.encounter.status),
                        'Resolve the current encounter before revealing the quest threat'
                    );

                    assert(
                        !quest.instanceId,
                        'Enter the linked instance to confront its threat'
                    );

                    assert(
                        !state.currentJourney &&
                        !state.activeInstanceId,
                        'Resolve travel before confronting this threat'
                    );

                    const linked = spawnLinkedQuestEncounter(
                        state,
                        quest.id
                    );

                    result = {
                        ok: true,
                        created: true,
                        action: 'quest_reveal_terminal',
                        questId: quest.id,
                        encounter: clone(linked.encounter),
                        state: linked.state
                    };

                    break;
                }

                case 'outdoor_elite': {
                    const state = clone(test.state);

                    assert(
                        test.action === 'reveal',
                        'Unsupported outdoor Elite action'
                    );

                    const node =
                        state.world?.zones?.[state.zone]
                            ?.regionMap?.nodes?.[state.currentLocationId];

                    assert(
                        node?.id === test.nodeId &&
                        node.explored === true &&
                        node.outdoorElite?.status === 'unresolved',
                        'There is no known unresolved outdoor Elite here'
                    );

                    const encounter = restoreOrCreateOutdoorElite(
                        state,
                        node
                    );

                    result = {
                        ok: true,
                        created: true,
                        action: 'reveal',
                        encounter: clone(encounter),
                        state
                    };

                    break;
                }

                case 'debug_create_rumor': {
                    const state = clone(test.state);
                    assert(state && typeof state === 'object', 'Debug rumor requires saved state');
                    assert(
                        !['active', 'spotted'].includes(state.encounter?.status),
                        'Resolve or avoid the current encounter before creating a test rumor'
                    );

                    const rumorId = test.inquiryId || `debug-rumor-${Date.now()}`;
                    const placeId = `debug-place-${rumorId}`;
                    const leadId = `debug-lead-${rumorId}`;

                    state.places ||= {};
                    state.leads ||= {};
                    state.routeEdges ||= [];

                    assert(!state.places[placeId] && !state.leads[leadId], `Debug rumor already exists: ${rumorId}`);

                    state.places[placeId] = {
                        id: placeId,
                        label: test.reason || 'Test Rumor Site',
                        zone: state.zone,
                        kind: 'test_rumor_site',
                        knownFrom: 'debug_test',
                        visited: false,
                        testOnly: true
                    };
                    state.leads[leadId] = {
                        id: leadId,
                        kind: 'rumor',
                        label: `Debug rumor: ${state.places[placeId].label}`,
                        claim: test.completionEvidence || 'A test rumor points to this destination.',
                        sourceId: 'debug_test',
                        targetType: 'place',
                        targetId: placeId,
                        status: 'known',
                        testOnly: true,
                        arrivalTest: true
                    };

                    recordCrewKnowledge(state, {
                        id: `knowledge-testimony-${leadId}`,
                        kind: 'testimony',
                        knowledgeType: 'testimony',
                        certainty: 'unverified_claim',
                        summary: state.leads[leadId].claim,
                        source: { id: leadId, type: 'debug_rumor_fixture' },
                        learnedAtLocationId: state.currentLocationId,
                        learnedAtZone: state.zone
                    });

                    const anchorId = savedPrimarySettlement(state, state.zone).locationId;
                    for (const testPlace of Object.values(state.places).filter(
                        place => place?.testOnly === true && Number(place.zone) === state.zone && place.id !== anchorId
                    )) {
                        if (!state.routeEdges.some(e =>
                            (e.fromId === anchorId && e.toId === testPlace.id) ||
                            (e.fromId === testPlace.id && e.toId === anchorId)
                        )) {
                            state.routeEdges.push({
                                fromId: anchorId,
                                toId: testPlace.id,
                                length: 1,
                                kind: 'debug_rumor_anchor_access',
                                testOnly: true
                            });
                        }
                    }

                    result = {
                        ok: true,
                        action: 'debug_create_rumor',
                        created: true,
                        leadId,
                        placeId,
                        label: state.places[placeId].label,
                        state
                    };
                    break;
                }
                case 'gm_proposal':
                    result = resolveGmQuestProposal(test);
                    break;
                case 'journey':
                    result = resolveJourneyAction(test);
                    break;

                case 'engage': {
                    const state = clone(test.state);
                    assert(state.encounter?.status === 'spotted', 'There is no spotted encounter to engage');
                    state.encounter.status = 'active';
                    result = { ok: true, action: 'engage', encounterId: state.encounter.id, state };
                    break;
                }
                case 'avoid': {
                    const state = clone(test.state);
                    assert(state.encounter?.status === 'spotted', 'There is no spotted encounter to avoid');
                    state.encounter.status = 'fled';
                    state.encounter.spottedDisposition = 'avoided';
                    result = { ok: true, action: 'avoid', created: true, encounterId: state.encounter.id, state };
                    break;
                }
                case 'turn':
                    result = resolveTurn({ state: test.state, actions: test.actions, rolls: test.rolls });
                    break;
                case 'social':
                    result = test.action === 'check_work'
                        ? resolveSocialWorkOpportunity(test)
                        : test.action === 'reveal_work'
                            ? resolveSocialWorkReveal(test)
                            : resolveSocialSeed(test);
                    break;
                case 'chronicle':
                    result = resolveChronicleAction(test);
                    break;
                case 'spine_log':
                    result = resolveSpineLog(test);
                    break;
                case 'subplot':
                    result = resolveSubplotAction(test);
                    break;
                case 'cast':
                    result = resolveCastAction(test);
                    break;
                case 'burn_names': {
                    const state = clone(test.state);
                    assert(state.world, 'Name burn requires saved world records');
                    state.world.usedNames ||= [];
                    const burned = [];
                    for (const name of test.names) {
                        assert(
                            typeof name === 'string' && name.length > 0,
                            'Name burn requires non-empty names'
                        );
                        if (!state.world.usedNames.includes(name)) {
                            state.world.usedNames.push(name);
                            burned.push(name);
                        }
                    }
                    result = {
                        ok: true,
                        action: 'burn_names',
                        burned,
                        usedNameCount: state.world.usedNames.length,
                        state
                    };
                    break;
                }
                case 'quest_delivery': {
                    const state = clone(test.state);
                    const questId = test.questId;
                    assert(typeof questId === 'string' && questId.length > 0, 'Quest delivery requires an explicit questId');
                    ensureQuestJournal(state);
                    const quest = findQuestById(state, questId);

                    if (quest?.status === 'complete' && quest.structureV2?.family === 'retrieve_item') {
                        result = { ok: true, created: false, action: 'quest_delivery', questId, state };
                        break;
                    }

                    assert(
                        quest?.status === 'in_progress' && quest.structureV2?.family === 'retrieve_item',
                        `No in-progress retrieval quest awaits ${questId}`
                    );
                    assert(
                        quest.deliveryReady === true && Boolean(quest.objectiveResolution),
                        'Quest cargo has not returned ready for delivery'
                    );
                    assert(
                        test.fromPendingFlush === true ||
                        (state.currentLocationId === quest.turnIn?.locationId && !state.currentJourney),
                        'The crew is not free at this quest turn-in location'
                    );
                    const cargo = quest.discoveries?.find(item => item.id === quest.turnIn?.discoveryId);
                    assert(
                        cargo?.kind === 'quest_item' && cargo.state === 'acquired',
                        'The locked quest cargo has not been recovered'
                    );

                    if (test.deferCompletion === true) {
                        state.pendingQuestCompletions ||= [];
                        const pendingId = `delivered:${quest.id}`;
                        const existingPending = state.pendingQuestCompletions.find(
                            entry => entry.id === pendingId
                        );
                        if (existingPending) {
                            const metaChanged = Boolean(
                                test.replyMeta &&
                                (
                                    existingPending.replyMeta?.replySlot !== test.replyMeta.replySlot ||
                                    existingPending.replyMeta?.swipeId !== test.replyMeta.swipeId
                                )
                            );
                            if (metaChanged) {
                                existingPending.replyMeta = clone(test.replyMeta);
                            }
                            result = {
                                ok: true,
                                created: metaChanged,
                                deferred: true,
                                action: 'quest_delivery',
                                questId: quest.id,
                                state
                            };
                            break;
                        }

                        state.pendingQuestCompletions.push({
                            id: pendingId,
                            kind: 'quest_delivery',
                            questId: quest.id,
                            ...(test.replyMeta ? { replyMeta: clone(test.replyMeta) } : {})
                        });
                        result = {
                            ok: true,
                            created: true,
                            deferred: true,
                            action: 'quest_delivery',
                            questId: quest.id,
                            state
                        };
                        break;
                    }

                    result = resolveQuestAction({
                        state,
                        questId: quest.id,
                        action: 'complete',
                        fromPendingFlush: test.fromPendingFlush === true,
                        objectiveCompleted: true,
                        completionEvidence:
                            `Delivered ${cargo.name || quest.facts?.cargo || 'the quest cargo'} to ${quest.turnIn.recipient}.`
                    });
                    result.action = 'quest_delivery';
                    break;

                }
                case 'prune_pending_completions': {
                    const state = clone(test.state);
                    const ids = new Set(Array.isArray(test.ids) ? test.ids : []);
                    const before = Array.isArray(state.pendingQuestCompletions)
                        ? state.pendingQuestCompletions.length
                        : 0;
                    if (before > 0 && ids.size > 0) {
                        state.pendingQuestCompletions = state.pendingQuestCompletions.filter(
                            entry => !ids.has(entry?.id)
                        );
                    }
                    const removed = before - (state.pendingQuestCompletions?.length || 0);
                    result = {
                        ok: true,
                        created: removed > 0,
                        action: 'prune_pending_completions',
                        removed,
                        state
                    };
                    break;
                }
                case 'quest':
                    result = test.action ? resolveQuestAction(test) : resolveQuestSeed(test);
                    break;
                default:
                    throw new Error(`Unknown mechanics kind: ${test.kind}`);
            }

            results.push({
                name,
                ok: result != null && result.ok !== false,
                result
            });
        } catch (error) {
            results.push({
                name,
                ok: false,
                error: error instanceof Error ? error.message : String(error)
            });
        }
    }

    const passed = results.filter(item => item.ok).length;
    return {
        ok: passed === results.length,
        total: results.length,
        passed,
        failed: results.length - passed,
        results
    };
}

/*
 * Between-fight recovery happens on the first overland travel step or
 * instance room move after combat, not immediately at victory. Leaving
 * Q'tik's post-fight HP visible lets the aftermath scene reflect the
 * damage she took while her regeneration tops her off on the move, and
 * any loose Shadow-Weasels lost in the fight reform to loose capacity.
 *
 * Tansy deliberately receives no out-of-combat HP healing; Shadow-Mender
 * only leeches in active combat so inns and potions keep their friction.
 */
function applyOutOfCombatRecovery(previousState, nextState, oneCase) {
    const isMoveOperation =
        oneCase?.kind === 'travel' ||
        (
            oneCase?.kind === 'instance' &&
            ['enter', 'move', 'exit'].includes(oneCase.action)
        );

    if (
        !isMoveOperation ||
        ['active', 'spotted'].includes(previousState?.encounter?.status) ||
        nextState.crew?.qtik?.hp <= 0 ||
        nextState.crew?.tansy?.hp <= 0
    ) {
        return null;
    }

    const maxHp = derived(nextState.crew).qtikMaxHp;
    const beforeHp = nextState.crew.qtik.hp;
    const hpRecovered = Math.max(0, maxHp - beforeHp);
    if (hpRecovered > 0) {
        nextState.crew.qtik.hp = maxHp;
    }

    const totalSlots = 3 + Math.floor((nextState.crew.level || 1) / 2);
    const looseCapacity = Math.max(
        0,
        totalSlots - shadowMechanics(nextState.crew).slots
    );
    const beforeWeasels = Number(nextState.crew.weasels?.active || 0);
    let weaselsRestored = 0;

    if (nextState.crew.weasels) {
        nextState.crew.weasels.max = totalSlots;
        if (beforeWeasels < looseCapacity) {
            weaselsRestored = looseCapacity - beforeWeasels;
            nextState.crew.weasels.active = looseCapacity;
        }
    }

    if (hpRecovered === 0 && weaselsRestored === 0) {
        return null;
    }

    return {
        character: 'qtik',
        beforeHp,
        afterHp: nextState.crew.qtik.hp,
        recovered: hpRecovered,
        weaselsBefore: beforeWeasels,
        weaselsAfter: nextState.crew.weasels?.active ?? beforeWeasels,
        weaselsRestored,
        reason: 'movement_out_of_combat'
    };
}

/*
 * Serialize state operations so two simultaneous tool calls cannot
 * both read the same revision and overwrite each other's changes.
 */
let aethermoorQueue = Promise.resolve();
function queueAethermoor(task) {
    const pending = aethermoorQueue.then(task);
    aethermoorQueue = pending.catch(() => {});
    return pending;
}

const AETHERMOOR_METADATA_KEY = 'aethermoorV2';

/*
 * Manual reset replaces this chat's mechanics state, not its transcript
 * or another chat's metadata. Serialize it with ordinary operations so
 * an in-flight save cannot restore the old campaign afterward.
 */
async function resetAethermoorCampaign(expectedMetadata = getContext().chatMetadata) {
    const owner = captureAethermoorOwner();

    assert(
        owner.metadata === expectedMetadata,
        'Chat changed. Reopen Debug in the intended campaign.'
    );

    return queueAethermoor(async () => {
        const context = getContext();
        const metadata = context.chatMetadata;

        assert(
            aethermoorOwnerIsCurrent(owner),
            'Chat or campaign changed. Reset cancelled.'
        );

        const stored = metadata?.[AETHERMOOR_METADATA_KEY];

        assert(
            metadata && stored?.state &&
            typeof context.saveMetadata === 'function',
            'This chat has no saved campaign to reset'
        );

        assert(
            !aethermoorInjectedHandoff ||
            aethermoorInjectedHandoff.metadata !== metadata ||
            aethermoorInjectedHandoff.consumed,
            'Wait for the current GM reply and handoff to finish before resetting'
        );

        const freshState = createInitialCampaignState();
        const previous = stored;

        assert(
            getContext().chatMetadata === metadata,
            'Chat changed; campaign was not reset'
        );

        metadata[AETHERMOOR_METADATA_KEY] = {
            revision: 1,
            state: freshState
        };

        try {
            await context.saveMetadata();

        } catch (error) {
            metadata[AETHERMOOR_METADATA_KEY] = previous;
            throw error;
        }

        return {
            ok: true,
            summary: stateSummary(
                freshState,
                metadata[AETHERMOOR_METADATA_KEY].revision
            )
        };
    });
}

/*
 * A fresh chat must be playable without a manually supplied state export.
 * Start with no encounter or opportunities: the crew discovers those
 * through play. Initialization consumes no campaign RNG rolls.
 */
function createInitialCampaignState() {
    const state = {
        zone: 1,
        rngState: createWorldSeed(),
        crew: {
            level: 1,
            xp: 0,
            purse: 0,
            qtik: {
                hp: 150,
                maxHp: 150,
                def: 1,
                regen: 2
            },
            tansy: {
                hp: 50,
                maxHp: 50
            },
            weasels: {
                active: 3,
                max: 3
            },
            shadows: {
                deck: [],
                active: []
            },
            gear: {
                tansy: {},
                qtik: {}
            }
        },
        inventory: {
            consumables: [],
            bagReserves: [],
            activeTradeListings: [],
            curios: [],
            supplies: []
        },
        encounter: null,
        activeQuest: null,
        quests: {
            offered: [],
            accepted: [],
            completed: [],
            failed: [],
            declined: [],
            abandoned: [],
            cancelled: []
        },
        inquiries: {},
        socialSeeds: {},
        reputation: {},
        gearGrantIds: {},
        discoveries: {},
        travelSteps: {},
        places: {},
        leads: {},
        routeEdges: [],
        currentLocationId: 'outpost-z1',
        currentPosition: { nodeId: 'outpost-z1' },
        currentJourney: null
    };

    ensureWorldRecords(state);
    ensureWorldLocation(state);

    const stats = derived(state.crew);

    state.crew.qtik.hp = stats.qtikMaxHp;
    state.crew.qtik.maxHp = stats.qtikMaxHp;
    state.crew.qtik.def = stats.def;
    state.crew.qtik.regen = stats.regen;
    state.crew.tansy.hp = stats.tansyMaxHp;
    state.crew.tansy.maxHp = stats.tansyMaxHp;

    checkImportedState(state);
    return state;
}

function checkImportedState(state) {

    assert(
        state && typeof state === 'object' && !Array.isArray(state),
        'Import requires a state object'
    );
    assert(ZONES[state.zone], 'Import requires a valid state.zone');
    assert(state.crew && state.crew.gear,
        'Import requires state.crew and its gear');
    assert(state.crew.gear.tansy && state.crew.gear.qtik,
        'Import requires both gear owner containers');
    assert(
        state.crew.shadows &&
        Array.isArray(state.crew.shadows.deck) &&
        Array.isArray(state.crew.shadows.active),
        'Import requires state.crew.shadows.deck and .active'
    );
    assert(
        state.inventory &&
        Array.isArray(state.inventory.bagReserves) &&
        Array.isArray(state.inventory.activeTradeListings) &&
        Array.isArray(state.inventory.consumables),
        'Import requires complete top-level state.inventory'
    );
    assert(
        state.gearGrantIds &&
        typeof state.gearGrantIds === 'object' &&
        !Array.isArray(state.gearGrantIds),
        'Import requires top-level state.gearGrantIds'
    );
    assert(
        Number.isInteger(state.rngState) && state.rngState > 0,
        'Import requires the saved positive rngState'
    );
    assert(
        state.inquiries && state.socialSeeds && state.reputation,
        'Import requires inquiries, socialSeeds, and reputation'
    );

    state.places ||= {};
    state.leads ||= {};
    state.currentLocationId ||= routeNodeId(state.zone, 'outpost');

    const currentSettlement = Object.values(
        state.world?.settlements || {}
    ).find(entry =>
        entry.locationId === state.currentLocationId
    );

    state.places[state.currentLocationId] ||= {
        id: state.currentLocationId,
        label: currentSettlement?.label || state.currentLocationId,
        zone: currentSettlement?.zone || state.zone,
        ...(currentSettlement
            ? { settlementId: currentSettlement.id }
            : {}),
        kind: currentSettlement ? 'settlement' : 'place'
    };

    const stats = derived(state.crew);
    int(state.crew.xp, 'crew.xp');
    int(state.crew.purse, 'crew.purse');
    int(state.crew.qtik.hp, 'qtik.hp');
    int(state.crew.tansy.hp, 'tansy.hp');

    assert(state.crew.qtik.hp <= stats.qtikMaxHp,
        "Q'tik HP exceeds derived maximum");
    assert(state.crew.tansy.hp <= stats.tansyMaxHp,
        'Tansy HP exceeds derived maximum');

    normalizeConsumableInventory(state.inventory);

    /*
     * Accept historical inventories without modern Matrix stacks
     * or permanent equipment identities. Validate established
     * identities and material quantities without creating rewards.
     */
    ensureEquipmentInventory(state);
    normalizeChroniclesState(state);

    if (state.encounter !== null) {
        validate(state);
    }

    return stats;
}

function stateSummary(state, revision) {
    const stats = derived(state.crew);
    const region = state.world?.zones?.[state.zone];

    /*
     * Diagnostic totals are derived from earned achievement IDs.
     * Do not persist a second copy of permanent privileges.
     */
    const privileges = achievementPrivileges(
        state.crew
    );

    return {
        revision,
        zone: state.zone,

        progression: {
            entryLevel: region?.entryLevel ?? null,
            difficulty: region?.difficulty ?? null,
            combatBase: zoneBaseLevel(state),
            equipmentLevel: zoneEquipmentLevel(state),
            economicLevel: zoneEconomicLevel(state),
            economicTier: zoneEconomicTier(state),
            legacy: region?.legacyProgression === true
        },

        level: state.crew.level,
        xp: state.crew.xp,
        nextXp: nextXp(state.crew.level),
        purse: state.crew.purse,
        qtikHp: state.crew.qtik.hp,
        qtikMaxHp: stats.qtikMaxHp,
        tansyHp: state.crew.tansy.hp,
        tansyMaxHp: stats.tansyMaxHp,
        atk: stats.atk,
        def: stats.def,
        weasels: state.crew.weasels.active,
        encounter: state.encounter && {
            id: state.encounter.id,
            status: state.encounter.status,
        foes: state.encounter.foes.map(foe => ({
            id: foe.id,
            role: foe.role,
            identity: foe.identity || null,
            level: foe.level,
            hp: foe.hp,
            maxHp: foe.maxHp,
            nextTelegraph: foe.nextTelegraph || null
        }))

        },
        bagItems: state.inventory.bagReserves.length,

        materials: {
            matrixStacks:
                state.inventory.matrices?.length || 0,

            matrixCount: (state.inventory.matrices || [])
                .reduce(
                    (total, stack) =>
                        total + stack.quantity,
                    0
                )
        },

        /*
         * Show earned benefits separately from effective capacity.
         * A default service such as Standard equipment finishing is
         * not reported as an earned achievement privilege.
         */
        systemPrivileges: {
            earned: Object.fromEntries(
                Object.entries(privileges)
                    .filter(([, value]) =>
                        Array.isArray(value)
                            ? value.length > 0
                            : value > 0
                    )
            ),

            tradeListingCapacity: tradeListingCapacity(
                state.crew,
                privileges
            ),

            concurrentRumorCapacity: concurrentRumorCapacity(
                state.crew,
                privileges
            )
        },

        activeTradeListings:
            state.inventory.activeTradeListings.length
    };
}

function migrateAethermoorHandoffs(stored) {
    return Array.isArray(stored?.handoffQueue)
        ? clone(stored.handoffQueue)
        : [];
}

function appendAethermoorHandoff(queue, entry, revision) {
    queue.push({
        id: `${revision}-${queue.length + 1}`,
        type: entry.type,
        packet: entry.packet,
        ...(entry.stepTitle ? { stepTitle: entry.stepTitle } : {}),
        ...(entry.location ? { location: entry.location } : {}),
        ...(entry.battlePacket ? { battlePacket: entry.battlePacket } : {}),
        ...(entry.aftermathPacket ? { aftermathPacket: entry.aftermathPacket } : {}),
        ...(entry.subtype ? { subtype: entry.subtype } : {}),
        ...(entry.encounterId ? { encounterId: entry.encounterId } : {}),
        ...(Array.isArray(entry.offerQuestIds) && entry.offerQuestIds.length > 0
            ? { offerQuestIds: [...entry.offerQuestIds] }
            : {}),
        ...(Array.isArray(entry.achievements)
            ? { achievements: clone(entry.achievements) }
            : {})
    });
}

/*
 * Bulk UI operations (equipping several items, listing several trades)
 * run as separate saved mechanics but reach the GM in one reply. Collapse
 * only immediately adjacent entries of the same mergeKind (skipping
 * trailing achievement cards unlocked by that action) so chronology
 * across room moves or fights is never scrambled.
 */
function appendMergedDiscoveryHandoff(
    queue,
    revision,
    mergeKind,
    header,
    line,
    stepTitle = null
) {
    let tailIndex = queue.length - 1;
    while (tailIndex >= 0 && queue[tailIndex].type === 'achievement') {
        tailIndex--;
    }

    const tail = tailIndex >= 0 ? queue[tailIndex] : null;
    if (tail && tail.type === 'discovery' && tail.mergeKind === mergeKind) {
        tail.packet = `${tail.packet}\n${line}`;
        return;
    }

    queue.push({
        id: `${revision}-${queue.length + 1}-${mergeKind}`,
        type: 'discovery',
        mergeKind,
        ...(stepTitle ? { stepTitle } : {}),
        packet: `${header}\n${line}`
    });
}

function shortLocationLabel(state) {
    if (state.activeInstanceId) {
        const inst = state.instances?.[state.activeInstanceId];
        return inst?.label || 'Instance';
    }

    if (state.currentJourney) {
        return `Road toward ${state.currentJourney.destinationLabel || 'next destination'}`;
    }
    const locId = state.currentLocationId;
    const settlement = Object.values(state.world?.settlements || {}).find(
        entry => entry.locationId === locId && entry.zone === state.zone
    );
    if (settlement) return settlement.label;
    const regionMap = state.world?.zones?.[state.zone]?.regionMap;
    return regionMap?.nodes?.[locId]
        ? regionNodeDisplayLabel(state, regionMap, locId)
        : (state.places?.[locId]?.label || zoneDisplayName(state, state.zone));
}

function captureAethermoorOwner() {
    const metadata = getContext().chatMetadata;
    return {
        metadata,
        worldSeed: metadata?.[AETHERMOOR_METADATA_KEY]?.state?.world?.seed ?? null
    };
}

function aethermoorOwnerIsCurrent(owner) {
    const metadata = getContext().chatMetadata;
    return Boolean(
        owner?.metadata &&
        metadata === owner.metadata &&
        (metadata[AETHERMOOR_METADATA_KEY]?.state?.world?.seed ?? null) === owner.worldSeed
    );
}

async function runStoredMechanic(args, owner = captureAethermoorOwner()) {
    return queueAethermoor(async () => {
        const context = getContext();
        const metadata = context.chatMetadata;

        assert(
            metadata && typeof context.saveMetadata === 'function',
            'Open a chat with metadata saving available'
        );

        assert(
            aethermoorOwnerIsCurrent(owner),
            'Chat or campaign changed while waiting. Operation cancelled.'
        );

        let stored = metadata[AETHERMOOR_METADATA_KEY];

        /*
         * World migration uses the same serialized save path as mechanics.
         * Preserve the full stored wrapper, including queued handoffs.
         * Never alter the original state until the save succeeds.
         */
        if (stored?.state) {
            const migratedState = clone(stored.state);

            if (ensureWorldRecords(migratedState)) {
                const previousStored = stored;

                assert(
                    getContext().chatMetadata === metadata,
                    'Chat changed during world initialization'
                );

                metadata[AETHERMOOR_METADATA_KEY] = {
                    ...stored,
                    revision: stored.revision + 1,
                    state: migratedState
                };

                try {
                    await context.saveMetadata();
                } catch (error) {
                    metadata[AETHERMOOR_METADATA_KEY] = previousStored;
                    throw error;
                }

                stored = metadata[AETHERMOOR_METADATA_KEY];
            }
        }

        /*
         * Batch cases were independent test fixtures before persistence.
         * Accept exactly one live operation per call so there is no
         * ambiguous choice of which result should become saved state.
         */
        const batch = Array.isArray(args.cases);

        if (batch) {
            assert(args.cases.length === 1,
                'Persistent mode accepts exactly one case per call');
        }

        const oneCase = batch ? args.cases[0] : null;

        if (oneCase?.kind === 'state') {
            if (oneCase.action === 'export') {
                assert(stored?.state, 'No saved Aethermoor state; initialize it first');
                return { ok: true, revision: stored.revision, state: clone(stored.state) };
            }

            assert(oneCase.action === 'initialize', 'State action must be initialize or export');
            assert(!stored, 'This chat already has saved state; initialization will not overwrite it');

            const initial = createInitialCampaignState();
            assert(getContext().chatMetadata === metadata, 'Chat changed during initialization; nothing was saved');

            metadata[AETHERMOOR_METADATA_KEY] = { revision: 1, state: initial };
            try {
                await context.saveMetadata();
            } catch (error) {
                delete metadata[AETHERMOOR_METADATA_KEY];
                throw error;
            }

            return { ok: true, initialized: true, summary: stateSummary(initial, 1) };
        }

        assert(stored?.state,
            'No saved Aethermoor state; import it first');

        assert(args.state === undefined,
            'State is stored by the extension; omit top-level state');
        assert(!batch || oneCase.state === undefined,
            'State is stored by the extension; omit case.state');

        const inventoryOperation = oneCase && (
            oneCase.kind === 'gear' ||
            oneCase.kind === 'trade' ||
            (oneCase.kind === 'vendor' &&
                oneCase.action === 'commit')
        );

        if (inventoryOperation) {
            const guard = oneCase.inventoryGuard;
            assert(
                guard &&
                guard.revision === stored.revision &&
                guard.worldSeed === stored.state.world.seed &&
                guard.metadata === metadata,
                'Inventory or campaign changed. Reopen this view and select the item again.'
            );
        }

        if (oneCase?.fromPendingFlush === true) {
            const pending = (stored.state.pendingQuestCompletions || [])
                .find(entry =>
                    entry.kind === oneCase.kind &&
                    entry.questId === oneCase.questId &&
                    (oneCase.kind === 'quest_delivery' ||
                        entry.questItemId === oneCase.questItemId)
                );

            assert(
                pending && retainedQuestEventExists(context.chat, pending),
                'The retained GM reply no longer contains this completion. Use the ordinary manual quest controls if needed.'
            );
        }

        const savedState = clone(stored.state);
        const input = batch

            ? {
                ...args,
                cases: [{
                    ...oneCase,
                    state: savedState
                }]
            }
            : {
                ...args,
                state: savedState
            };

        const output = batch
            ? resolveBatch(input)
            : resolveTurn(input);

        assert(output?.ok !== false,
            batch
                ? output.results?.[0]?.error ||
                  'Mechanics case failed; state unchanged'
                : output.error ||
                  'Mechanics operation failed; state unchanged'
        );

        const caseResult = batch
            ? output.results[0].result
            : output;

        /*
         * Reference, stock, and food-list operations do not return
         * mutated state. They are read-only.
         */
        if (!caseResult?.state) {
            return output;
        }

        // A repeated [moved] message reuses its locked result without
        // saving another revision or replacing a pending handoff.
        if (
            batch &&
            caseResult.created === false &&
            (
                oneCase.kind === 'travel' ||
                oneCase.kind === 'instance' ||
                oneCase.kind === 'encounter_request' ||
                oneCase.kind === 'supplies' ||
                (oneCase.kind === 'currency' && oneCase.action === 'spend') ||
                (oneCase.kind === 'curio' && oneCase.action === 'rename') ||
                oneCase.kind === 'stock_names' ||
                oneCase.kind === 'zone_spine' ||
                oneCase.kind === 'regional_identity' ||
                oneCase.kind === 'chronicle' ||
                oneCase.kind === 'cast' ||
                oneCase.kind === 'spine_log' ||
                oneCase.kind === 'gm_proposal' ||
                oneCase.kind === 'msq' ||
                oneCase.kind === 'quest_event' ||
                oneCase.kind === 'quest_label' ||
                oneCase.kind === 'foe_names' ||
                oneCase.kind === 'quest_delivery' ||
                oneCase.kind === 'prune_pending_completions' ||
                (
                    oneCase.kind === 'social' &&
                    [
                        'check_work',
                        'reveal_work'
                    ].includes(oneCase.action)
                )
            )
        ) {

            const { state: _saved, ...visibleResult } = caseResult;
            return {
                ok: true,
                total: 1,
                passed: 1,
                failed: 0,
                results: [{
                    ...output.results[0],
                    result: visibleResult
                }],
                summary: stateSummary(stored.state, stored.revision)
            };
        }

        /*
         * Resolve known rumors only at a confirmed location: an unfinished
         * journey, including deferred final-segment arrival, blocks this.
         * Running here also allows a deferred hook to become an offer after
         * the quest slot becomes available while the crew remains at the site.
         *
         * State reads return earlier and never run this integration.
         * Rumor state and its narration packets share the operation's save,
         * so a failed save cannot leave an independently committed outcome.
         */
    const arrivedRumors = resolveArrivedRumors(caseResult.state);
    const nextState = arrivedRumors.state;

    if (arrivedRumors.resolutions.length > 0) {
        caseResult.rumorArrivals = arrivedRumors.resolutions;
    }

    /*
     * All ordinary ownership changes converge here, including
     * equipment awarded by rumor resolution after the original
     * mechanic has already returned.
     *
     * Assign identities before evaluating achievements so future
     * crafting and equipment-retention milestones can inspect the
     * exact item owned by the crew.
     *
     * Historical receipts and prospective rewards are deliberately
     * outside this ownership boundary.
     *
     * The transaction remains detached from saved metadata. If a
     * later validation or save fails, neither the new equipment nor
     * the identity sequence is committed independently.
     */
    ensureEquipmentInventory(nextState);

    const recovery = applyOutOfCombatRecovery(
        savedState,
        nextState,
        oneCase
    );

        if (recovery) {
            caseResult.outOfCombatRecovery = recovery;
        }

        const unlockedAchievements = evaluateAethermoorAchievements(
            savedState,
            nextState,
            caseResult,
            oneCase,
            recovery
        );

        const justClearedFight =
            (batch ? oneCase?.kind === 'turn' : Boolean(args.actions)) &&
            nextState.encounter?.status === 'cleared' &&
            savedState.encounter?.status !== 'cleared';

        if (unlockedAchievements.length > 0) {
            caseResult.unlockedAchievements = unlockedAchievements.map(a => a.id);

            if (
                justClearedFight &&
                nextState.encounter?.victoryReceipt?.postFightHp &&
                nextState.encounter.victoryReceipt.encounterId ===
                    nextState.encounter.id
            ) {
                const postStats = derived(nextState.crew);
                nextState.encounter.victoryReceipt.postFightHp.qtik =
                    nextState.crew.qtik.hp;
                nextState.encounter.victoryReceipt.postFightHp.qtikMax =
                    postStats.qtikMaxHp;
                nextState.encounter.victoryReceipt.postFightHp.tansy =
                    nextState.crew.tansy.hp;
                nextState.encounter.victoryReceipt.postFightHp.tansyMax =
                    postStats.tansyMaxHp;
                nextState.encounter.victoryReceipt.unlockedAchievements =
                    unlockedAchievements;
            }
        }

        caseResult.state = nextState;
        assert(getContext().chatMetadata === metadata,
            'Chat changed during operation; nothing was saved');

        const previous = metadata[AETHERMOOR_METADATA_KEY];
        const revision = previous.revision + 1;
        const handoffQueue = migrateAethermoorHandoffs(stored);

        const isCombatTurn = batch
            ? oneCase?.kind === 'turn'
            : Boolean(args.actions);

        /*
         * A player may resolve the whole fight in the UI before sending
         * their next fictional reply. At victory, use the saved receipt
         * for the entire fight, not just the final turn's result, and fold
         * in any unconsumed achievements unlocked on earlier turns of the
         * same fight so they render together with the post-fight cards.
         */
        const completedFightReceipt =
            isCombatTurn &&
            nextState.encounter?.status === 'cleared' &&
            nextState.encounter.victoryReceipt?.encounterId ===
                nextState.encounter.id
                ? nextState.encounter.victoryReceipt
                : null;

        if (completedFightReceipt && nextState.encounter?.id) {
            const combinedAchievements = [];
            const seenAchIds = new Set();
            const pushAch = ach => {
                if (ach?.id && !seenAchIds.has(ach.id)) {
                    seenAchIds.add(ach.id);
                    combinedAchievements.push(ach);
                }
            };

            for (let index = 0; index < handoffQueue.length; index++) {
                const entry = handoffQueue[index];
                if (
                    entry.type === 'achievement' &&
                    entry.encounterId === nextState.encounter.id &&
                    Array.isArray(entry.achievements)
                ) {
                    entry.achievements.forEach(pushAch);
                    handoffQueue.splice(index, 1);
                    index--;
                }
            }

            (completedFightReceipt.unlockedAchievements || []).forEach(pushAch);
            unlockedAchievements.forEach(pushAch);

            if (combinedAchievements.length > 0) {
                completedFightReceipt.unlockedAchievements = combinedAchievements;
            }
        }

        const fightLocation = isCombatTurn
            ? shortLocationLabel(savedState)
            : null;

        const completedFightParts = completedFightReceipt
            ? combatRecapParts(completedFightReceipt, nextState)
            : null;

        const narrationPacket = completedFightParts
            ? `${completedFightParts.battlePacket}\n\n${completedFightParts.aftermathPacket}`
            : isCombatTurn
                ? combatNarrationPacket(
                    {
                        ...caseResult,
                        summary: stateSummary(nextState, revision)
                    },
                    batch ? oneCase.actions : args.actions
                )
                : null;

        const questActionPacket =
            batch &&
            oneCase?.kind === 'quest' &&
            oneCase.action === 'accept' &&
            caseResult.introduceMsqOffer === true
                ? msqOfferNarrationPacket(caseResult.quest, nextState)
                : batch &&
                  oneCase?.kind === 'gm_proposal' &&
                  oneCase.action === 'accept' &&
                  caseResult.quest
                    ? questActionNarrationPacket(
                        {
                            ...caseResult,
                            quest: caseResult.quest
                        },
                        'accept'
                    )
                    : batch &&
                      oneCase?.kind === 'quest' &&
                      ['accept', 'decline', 'cancel', 'fail', 'complete']
                          .includes(oneCase.action)
                        ? questActionNarrationPacket(
                            {
                                ...caseResult,
                                quest: caseResult.quest
                            },
                            oneCase.action
                        )
                        : null;

        const questDeliveryPacket =
            batch &&
            oneCase?.kind === 'quest_delivery' &&
            caseResult.created !== false &&
            caseResult.deferred !== true
                ? questDeliveryNarrationPacket(
                    caseResult,
                    caseResult.quest,
                    { preHandover: oneCase.name === 'manual_quest_delivery' }
                )
                : null;

        const previousEncounter = savedState.encounter;
        const nextEncounter = nextState.encounter;
        const beganNewEncounter =
            ['active', 'spotted'].includes(nextEncounter?.status) &&
            (
                nextEncounter.id !== previousEncounter?.id ||
                !['active', 'spotted'].includes(previousEncounter?.status)
            );

        const encounterDiscoveryPacket =
            beganNewEncounter ||
            (
                batch &&
                oneCase?.kind === 'quest_reveal_terminal' &&
                caseResult.created !== false &&
                nextEncounter
            )
                ? [
                    discoveryNarrationPacket(nextEncounter, nextState),
                    ...(nextEncounter.questTerminal
                        ? [
                            questTerminalNarrationPacket(
                                nextEncounter,
                                findQuestById(
                                    nextState,
                                    nextEncounter.questTerminal.questId
                                )
                            )
                        ]
                        : [])
                ].join('\n\n')
                : null;

        const discoveryPacket =
            (
                caseResult.journey ||
                (
                    batch &&
                    oneCase?.kind === 'travel' &&
                    caseResult.created
                )
            )
                ? [
                    ...(oneCase?.kind === 'travel' &&
                        caseResult.created &&
                        freeZoneSettlement(savedState) &&
                        !freeZoneSettlement(nextState)
                        ? [
                            'DEPARTURE FROM SETTLEMENT: Resolve any explicitly ordered or paid civilian purchases before narrating departure. Do not invent a meal, toll, supply purchase or expense merely because the crew is leaving.',
                            civilianExpensePacket()
                        ]
                        : []),
                    travelNarrationPacket(caseResult, nextState)
                ].join('\n\n')

            : batch &&
              oneCase?.kind === 'sync_location' &&
              caseResult.created
                ? (() => {
                    const completed = [
                        ...(caseResult.questCompletions || []),
                        ...(caseResult.questObjectiveSecuredList || [])
                            .map(entry => entry.questCompletion)
                            .filter(Boolean)
                    ];
                    if (completed.length === 0) return null;
                    return completed
                        .map(entry => {
                            const doneQuest = findQuestById(nextState, entry.questId);
                            return doneQuest
                                ? questActionNarrationPacket(
                                    {
                                        rewards: entry.rewards,
                                        levelUps: entry.levelUps || [],
                                        quest: doneQuest,
                                        state: nextState
                                    },
                                    'complete'
                                )
                                : null;
                        })
                        .filter(Boolean)
                        .join('\n\n') || null;
                })()

            : batch &&
              oneCase?.kind === 'instance' &&
              oneCase.action === 'open_chest' &&
              caseResult.created
                ? [
                    instanceChestNarrationPacket(caseResult),
                    ...(caseResult.loot?.bossHaul
                        ? [
                            `BOSS VAULT HAUL: an additional ${caseResult.loot.bossHaul.silver} silver spills from the boss cache (already added to the purse).`,
                            'Display this exact System loot HTML card verbatim (visible to Q’tik and Tansy):',
                            acquiredItemsCardHtml([
                                { kind: 'silver', silver: caseResult.loot.bossHaul.silver }
                            ])
                        ]
                        : [])
                ].join('\n\n')

                : batch &&
                  oneCase?.kind === 'instance' &&
                  ['enter', 'move', 'exit'].includes(oneCase.action) &&
                  caseResult.created
                    ? instanceNarrationPacket(caseResult)

                : batch &&
                  oneCase?.kind === 'shadows' &&
                  oneCase.action === 'bind_imprints' &&
                  Array.isArray(caseResult.bound) &&
                  caseResult.bound.length > 0
                    ? shadowBindNarrationPacket(caseResult)

                : batch &&
                  oneCase?.kind === 'consumable' &&
                  oneCase.action === 'use' &&
                  caseResult.recipient
                    ? inventoryActionNarrationPacket(caseResult, 'use')

                    : batch &&
                      oneCase?.kind === 'inn' &&
                      caseResult.restRecovery
                        ? innRestNarrationPacket(
                            caseResult,
                            currentZoneSettlement(nextState)
                          )

                : batch &&
                  oneCase?.kind === 'trade' &&
                  ['settle', 'settle_all'].includes(oneCase.action) &&
                  Array.isArray(caseResult.settlements) &&
                  caseResult.settlements.length > 0
                    ? tradeSettleNarrationPacket(caseResult)

                : batch &&
                  oneCase?.kind === 'vendor' &&
                  oneCase.action === 'commit' &&
                  caseResult.created
                    ? blacksmithTransactionNarrationPacket(
                        caseResult.receipt,
                        currentZoneSettlement(nextState)
                      )

                : batch &&
                  oneCase?.kind === 'herbalist' &&
                  oneCase.action === 'commit' &&
                  caseResult.created
                    ? herbalistTransactionNarrationPacket(
                        caseResult.receipt,
                        currentZoneSettlement(nextState)
                      )

                : batch &&
                  oneCase?.kind === 'world' &&
                  oneCase.action === 'extend_stay' &&
                  caseResult.created
                    ? extendStayNarrationPacket(caseResult)

                    : questDeliveryPacket
                        ? questDeliveryPacket

                    : questActionPacket
                        ? questActionPacket

                    : batch &&
                      oneCase?.kind === 'quest_event' &&
                      caseResult.created &&
                      caseResult.deferred !== true
                        ? questDiscoveryNarrationPacket(
                            caseResult,
                            caseResult.quest ||
                                findQuestByDiscoveryId(
                                    nextState,
                                    oneCase.questItemId
                                )
                        )

                    : batch &&
                      oneCase?.kind === 'avoid' &&
                      caseResult.created
                        ? avoidEncounterNarrationPacket(nextEncounter)

                : null;

        /*
         * Only the latest report for this encounter should reach the
         * next GM reply. When an encounter is fought or avoided before
         * its initial spotted announcement was narrated, prune that
         * superseded "spotted, not engaged" handoff as well.
         */
        const resolvesSpottedEncounter =
            Boolean(narrationPacket) ||
            (batch && oneCase?.kind === 'avoid' && caseResult.created);

        const replacedSwipeEncounterId =
            batch &&
            oneCase?.kind === 'encounter_request' &&
            previousEncounter?.id &&
            nextEncounter?.id &&
            previousEncounter.id !== nextEncounter.id &&
            Number.isInteger(previousEncounter.narrativeReplySlot) &&
            previousEncounter.narrativeReplySlot === nextEncounter.narrativeReplySlot
                ? previousEncounter.id
                : null;

        if (replacedSwipeEncounterId) {
            for (let index = handoffQueue.length - 1; index >= 0; index--) {
                const entry = handoffQueue[index];
                if (
                    entry.subtype === 'encounter_spotted' &&
                    entry.encounterId === replacedSwipeEncounterId
                ) {
                    handoffQueue.splice(index, 1);
                }
            }
        }

        if (resolvesSpottedEncounter && nextState.encounter?.id) {
            for (let index = handoffQueue.length - 1; index >= 0; index--) {
                const entry = handoffQueue[index];
                if (entry.encounterId !== nextState.encounter.id) {
                    continue;
                }

                // Only a comprehensive victory recap replaces previous
                // combat turns. Escape and defeat retain pending history.
                if (
                    entry.subtype === 'encounter_spotted' ||
                    (
                        completedFightReceipt &&
                        entry.type === 'combat' &&
                        entry.subtype !== 'combat_attempt_ended'
                    )
                ) {
                    handoffQueue.splice(index, 1);
                }
            }
        }

        const stripImprints = text =>
            typeof text === 'string'
                ? text.replace(/\nSHADOW IMPRINTS DETECTED — [^\n]*\n[^\n]*/g, '')
                : text;

        if (batch && oneCase?.kind === 'shadows' && oneCase.action === 'dismiss_imprints') {
            for (const entry of handoffQueue) {
                if (entry.type === 'combat') {
                    entry.packet = stripImprints(entry.packet);
                    if (entry.aftermathPacket) {
                        entry.aftermathPacket = stripImprints(entry.aftermathPacket);
                    }
                }
            }
        }

        const isMoveDiscovery =
            Boolean(caseResult.journey) ||
            (batch && oneCase?.kind === 'travel' && caseResult.created) ||
            (batch && oneCase?.kind === 'instance' && ['enter', 'move', 'exit'].includes(oneCase.action) && caseResult.created);

        const discoveryStepTitle =
            batch && oneCase?.kind === 'instance' && oneCase.action === 'enter'
                ? `ENTER ${String(nextState.instances?.[oneCase.instanceId]?.label || 'INSTANCE').toUpperCase()}`
                : batch && oneCase?.kind === 'instance' && oneCase.action === 'move'
                    ? (caseResult.roomId === 'boss_chamber'
                        ? 'ENTER BOSS CHAMBER'
                        : caseResult.firstVisit
                            ? 'EXPLORE NEW CHAMBER'
                            : 'RETRACE THROUGH SITE')
                    : batch && oneCase?.kind === 'instance' && oneCase.action === 'exit'
                        ? 'EXIT INSTANCE'
                        : batch && oneCase?.kind === 'instance' && oneCase.action === 'open_chest'
                            ? 'OPEN CHEST'
                            : batch && oneCase?.kind === 'travel' && caseResult.destinationLabel
                                ? `MOVE TO ${String(caseResult.destinationLabel).toUpperCase()}`
                                : batch && oneCase?.kind === 'travel'
                                    ? 'OVERLAND TRAVEL'
                                        : batch && oneCase?.kind === 'shadows' && oneCase.action === 'bind_imprints'
                                            ? 'SHADOW IMPRINTS BOUND'
                                            : batch && oneCase?.kind === 'consumable'
                                                ? 'CONSUMABLE USED'
                                            : batch && oneCase?.kind === 'inn'
                                                ? 'INN ROOM PAID'
                                                : batch && oneCase?.kind === 'trade'
                                                    ? 'AETHER-NET SETTLEMENT'
                                                    : batch && oneCase?.kind === 'vendor' &&
                                                      oneCase.action === 'commit'
                                                        ? 'BLACKSMITH TRANSACTION'
                                                    : batch && oneCase?.kind === 'herbalist' &&
                                                      oneCase.action === 'commit'
                                                        ? 'HERBALIST TRANSACTION'
                                                    : batch && oneCase?.kind === 'world' &&
                                                      oneCase.action === 'extend_stay'
                                                        ? `EXTEND STAY (ACT ${caseResult.stayAct || 2})`
                                                        : questDeliveryPacket
                                                            ? 'QUEST COMPLETED (DELIVERY)'
                                                            : questActionPacket
                                                                ? `QUEST ${String(oneCase.action || '').toUpperCase()}`
                                                                : batch && oneCase?.kind === 'quest_event'
                                                                    ? 'QUEST DISCOVERY'
                                                                    : batch && oneCase?.kind === 'avoid'
                                                                        ? 'ENCOUNTER AVOIDED'
                                                                        : null;

        const deferredOfferQuestIds = [];
        const travelOfferQuestId =
            batch && oneCase?.kind === 'travel' && caseResult.created && caseResult.questOffer?.id
                ? caseResult.questOffer.id
                : null;
        if (travelOfferQuestId) deferredOfferQuestIds.push(travelOfferQuestId);

        if (discoveryPacket) {
            appendAethermoorHandoff(
                handoffQueue,
                {
                    type: 'discovery',
                    ...(isMoveDiscovery ? { subtype: 'move' } : {}),
                    ...(discoveryStepTitle ? { stepTitle: discoveryStepTitle } : {}),
                    ...(travelOfferQuestId ? { offerQuestIds: [travelOfferQuestId] } : {}),
                    packet: discoveryPacket
                },
                revision
            );
        }

        if (batch && oneCase?.kind === 'gear' && oneCase.action === 'equip') {
            const item = caseResult.equipped;
            const replaced =
                caseResult.replaced &&
                Number(caseResult.replaced.stat) > 0
                    ? caseResult.replaced
                    : null;
            const equipLoc = shortLocationLabel(nextState);
            appendMergedDiscoveryHandoff(
                handoffQueue,
                revision,
                'gear_equip',
                'Reflect this equipment change naturally if relevant:',
                `- ${item.owner === 'qtik' ? "Q'tik" : 'Tansy'} equipped ` +
                `${item.name || 'unnamed gear'}` +
                (replaced
                    ? ` (replacing ${replaced.name || 'the previous item'})`
                    : ''),
                `GEAR EQUIPPED (AT ${equipLoc.toUpperCase()})`
            );
        }

        if (
            batch &&
            oneCase?.kind === 'trade' &&
            ['list', 'withdraw'].includes(oneCase.action) &&
            caseResult.item
        ) {
            const verb = oneCase.action === 'list'
                ? 'Listed on the Aether-Net'
                : 'Withdrew from the Aether-Net';
            appendMergedDiscoveryHandoff(
                handoffQueue,
                revision,
                'trade_listing',
                'Reflect this Aether-Net activity naturally if relevant:',
                `- ${verb}: ${caseResult.item.name || 'unnamed item'}`,
                'AETHER-NET LISTINGS'
            );
        }

        if (
            batch &&
            oneCase?.kind === 'curio' &&
            oneCase.action === 'sell' &&
            caseResult.curio
        ) {
            const curioSettlement = currentZoneSettlement(nextState);
            const parts = curioSaleHandoffParts(caseResult, curioSettlement);
            if (parts) {
                appendMergedDiscoveryHandoff(
                    handoffQueue,
                    revision,
                    'curio_sale',
                    parts.header,
                    parts.line,
                    'CURIO SALE'
                );
            }
        }

        if (
            batch &&
            oneCase?.kind === 'travel' &&
            caseResult.created &&
            caseResult.dungeonClue
        ) {
            appendAethermoorHandoff(
                handoffQueue,
                {
                    type: 'discovery',
                    stepTitle: 'DUNGEON CLUE DISCOVERED',
                    packet: dungeonCluePacket(caseResult.dungeonClue)
                },
                revision
            );
        }

        if (
            batch &&
            oneCase?.kind === 'travel' &&
            caseResult.created &&
            caseResult.dungeonDiscovery
        ) {
            appendAethermoorHandoff(
                handoffQueue,
                {
                    type: 'discovery',
                    stepTitle: 'ZONE DUNGEON DISCOVERED',
                    packet: dungeonDiscoveryPacket(caseResult.dungeonDiscovery)
                },
                revision
            );
        }

        if (encounterDiscoveryPacket) {
            appendAethermoorHandoff(
                handoffQueue,
                {
                    type: 'discovery',
                    subtype: 'encounter_spotted',
                    stepTitle: 'ENCOUNTER SPOTTED',
                    encounterId: nextEncounter?.id,
                    packet: encounterDiscoveryPacket
                },
                revision
            );
        }

        const combatOfferQuestId =
            completedFightReceipt?.packDrop?.questId || null;
        if (combatOfferQuestId) deferredOfferQuestIds.push(combatOfferQuestId);

        if (narrationPacket) {
            appendAethermoorHandoff(
                handoffQueue,
                {
                    type: 'combat',
                    encounterId: nextState.encounter?.id,
                    ...(['fled', 'dead'].includes(nextState.encounter?.status)
                        ? { subtype: 'combat_attempt_ended' }
                        : {}),
                    ...(fightLocation ? { location: fightLocation } : {}),
                    ...(combatOfferQuestId ? { offerQuestIds: [combatOfferQuestId] } : {}),
                    ...(completedFightParts
                        ? {
                            battlePacket: completedFightParts.battlePacket,
                            aftermathPacket: completedFightParts.aftermathPacket
                        }
                        : {
                            stepTitle: `COMBAT AT ${String(fightLocation || 'CURRENT LOCATION').toUpperCase()}`
                        }),
                    packet: narrationPacket
                },
                revision
            );
        }

        const rumorPackets = arrivedRumors.packets;
        const rumorOfferQuestIds = arrivedRumors.resolutions
            .map(entry => entry.questId)
            .filter(Boolean);
        deferredOfferQuestIds.push(...rumorOfferQuestIds);

        rumorPackets.forEach((packet, index) => {
            appendAethermoorHandoff(
                handoffQueue,
                {
                    type: 'rumor_arrival',
                    stepTitle: 'RUMOR ARRIVAL',
                    ...(index === 0 && rumorOfferQuestIds.length > 0
                        ? { offerQuestIds: rumorOfferQuestIds }
                        : {}),
                    packet
                },
                revision
            );
        });

        if (unlockedAchievements.length > 0) {
            if (!completedFightReceipt) {
                appendAethermoorHandoff(
                    handoffQueue,
                    {
                        type: 'achievement',
                        stepTitle: 'ACHIEVEMENT UNLOCKED',
                        ...(isCombatTurn && nextState.encounter?.id
                            ? { encounterId: nextState.encounter.id }
                            : {}),
                        achievements: unlockedAchievements,
                        packet: [
                            'Display this exact System Achievement HTML card ' +
                                'verbatim (visible to Q’tik and Tansy, not ordinary NPCs):',
                            achievementUnlockedCardHtml(unlockedAchievements),
                            'All listed rewards — stat bonuses, permanent privileges ' +
                                'and one-time supplies — are already applied to saved state.'
                        ].join('\n')
                    },
                    revision
                );
            }
        }

        const preservedLastTurnHandoff = previous.lastTurnHandoff
            ? clone(previous.lastTurnHandoff)
            : null;

        if (
            preservedLastTurnHandoff &&
            Array.isArray(preservedLastTurnHandoff.entries)
        ) {
            if (replacedSwipeEncounterId) {
                preservedLastTurnHandoff.entries =
                    preservedLastTurnHandoff.entries.filter(
                        entry => !(
                            entry.subtype === 'encounter_spotted' &&
                            entry.encounterId === replacedSwipeEncounterId
                        )
                    );
            }

            if (resolvesSpottedEncounter && nextState.encounter?.id) {
                preservedLastTurnHandoff.entries =
                    preservedLastTurnHandoff.entries.filter(
                        entry => !(
                            (
                                entry.subtype === 'encounter_spotted' ||
                                (
                                    completedFightReceipt &&
                                    entry.type === 'combat' &&
                                    entry.subtype !== 'combat_attempt_ended'
                                )
                            ) &&
                            entry.encounterId === nextState.encounter.id
                        )
                    );
            }

            if (
                batch &&
                oneCase?.kind === 'shadows' &&
                oneCase.action === 'dismiss_imprints'
            ) {
                for (const entry of preservedLastTurnHandoff.entries) {
                    if (entry.type === 'combat') {
                        entry.packet = stripImprints(entry.packet);
                        if (entry.aftermathPacket) {
                            entry.aftermathPacket = stripImprints(entry.aftermathPacket);
                        }
                    }
                }
            }
        }

        metadata[AETHERMOOR_METADATA_KEY] = {
            revision,
            state: nextState,
            handoffQueue,
            ...(preservedLastTurnHandoff
                ? { lastTurnHandoff: preservedLastTurnHandoff }
                : {})
        };

        try {
            await context.saveMetadata();

        } catch (error) {
            metadata[AETHERMOOR_METADATA_KEY] = previous;
            throw error;
        }
        
        if (oneCase?.deferNotifications !== true) {
            aethermoorUi.scheduleAethermoorContractNotifications(
                savedState,
                nextState,
                metadata,
                { skipOfferedQuestIds: deferredOfferQuestIds }
            );
        }

        /*
         * The full machine state stays in chat metadata, rather than
         * being copied through the prompt or tool response.
         */
        const { state: _saved, ...visibleResult } = caseResult;

        if (batch) {
            return {
                ok: true,
                total: 1,
                passed: 1,
                failed: 0,
                results: [{
                    ...output.results[0],
                    result: visibleResult
                }],
                summary: stateSummary(nextState, revision)
            };
        }

        return {
            ...visibleResult,
            summary: stateSummary(nextState, revision)
        };
    });
}

function normalizeEncounterPotionUses(encounter) {
    if (!encounter.potionUsesByCharacter) {
        const legacyTotal = Number(encounter.potionsUsed || 0);
        int(legacyTotal, 'encounter.potionsUsed');
        assert(
            legacyTotal <= 4,
            'Legacy shared potion-use count exceeds its old limit'
        );

        // Existing saves used one shared limit of four. Preserve that
        // expenditure conservatively by assigning it to Q'tik.
        encounter.potionUsesByCharacter = {
            qtik: legacyTotal,
            tansy: 0
        };
    }

    const uses = encounter.potionUsesByCharacter;

    assert(
        uses && typeof uses === 'object' && !Array.isArray(uses),
        'Potion-use counts must be an object'
    );

    uses.qtik = Number(uses.qtik || 0);
    uses.tansy = Number(uses.tansy || 0);

    int(uses.qtik, 'Q\'tik potion uses');
    int(uses.tansy, 'Tansy potion uses');

    assert(uses.qtik <= 4, "Q'tik has exceeded four potion uses");
    assert(uses.tansy <= 4, 'Tansy has exceeded four potion uses');

    // Keep the old total as a read-compatible summary.
    encounter.potionsUsed = uses.qtik + uses.tansy;

    return uses;
}

/*
 * Diagnostics live outside the machine state and gameplay revision.
 * Use the same queue as mechanics so diagnostic saves cannot race a
 * mechanics save. Records are bounded and never interpreted as events.
 * Disabling recording preserves existing evidence; Clear removes it.
 */
const AETHERMOOR_DEBUG_KEY = 'aethermoorNarrationDebug';
const AETHERMOOR_DEBUG_LIMIT = 100;

function saveNarrationDebugChange(metadata, change) {
    return queueAethermoor(async () => {
        const context = getContext();
        if (context.chatMetadata !== metadata) return;

        const previous = metadata[AETHERMOOR_DEBUG_KEY];
        const next = previous
            ? clone(previous)
            : { enabled: false, entries: [] };

        change(next);
        next.entries = (next.entries || [])
            .slice(-AETHERMOOR_DEBUG_LIMIT);
        next.errors = (next.errors || [])
            .slice(-AETHERMOOR_DEBUG_LIMIT);
        metadata[AETHERMOOR_DEBUG_KEY] = next;

        try {
            await context.saveMetadata();
        } catch (error) {
            if (previous === undefined) {
                delete metadata[AETHERMOOR_DEBUG_KEY];
            } else {
                metadata[AETHERMOOR_DEBUG_KEY] = previous;
            }
            throw error;
        }
    });
}

function recordNarrationDebug(type, details) {
    const metadata = getContext().chatMetadata;
    if (metadata?.[AETHERMOOR_DEBUG_KEY]?.enabled !== true) return;

    const dedupeKey = type === 'assistant_notification'
        ? `reply:${details?.messageId ?? 'none'}:${worldHash(String(details?.text ?? ''))}`
        : null;

    // Capture values now, before queued work or message rendering changes them.
    const entry = {
        time: new Date().toISOString(),
        type,
        revision: metadata[AETHERMOOR_METADATA_KEY]?.revision ?? null,
        ...(dedupeKey ? { dedupeKey } : {}),
        details: clone(details)
    };

    void saveNarrationDebugChange(metadata, debug => {
        if (
            dedupeKey &&
            debug.entries.some(saved => saved.dedupeKey === dedupeKey)
        ) {
            return;
        }
        debug.entries.push(entry);
    }).catch(error => {
        console.warn('[Aethermoor] Diagnostic save failed', error);
    });
}

const AETHERMOOR_HANDOFF_MARKER =
    '<aethermoor-mechanics-handoff>';

const AETHERMOOR_HANDOFFS_PAUSED_KEY =
    'aethermoorRoleplayHandoffsPaused';

function readAethermoorHandoffsPaused() {
    try {
        return localStorage.getItem(
            AETHERMOOR_HANDOFFS_PAUSED_KEY
        ) === 'true';
    } catch (_error) {
        return false;
    }
}

function setAethermoorHandoffsPaused(paused) {
    aethermoorRoleplayHandoffsPaused = Boolean(paused);

    try {
        localStorage.setItem(
            AETHERMOOR_HANDOFFS_PAUSED_KEY,
            String(aethermoorRoleplayHandoffsPaused)
        );
    } catch (error) {
        console.warn(
            '[Aethermoor] Could not save handoff pause setting',
            error
        );
    }

    aethermoorUi.updateAethermoorPauseButton();
}

/*
 * Prompt context is for roleplay, not extension development.
 * The manual switch handles technical conversations that cannot be
 * reliably classified from prose. CODE COPY pastes are an additional
 * narrow automatic safeguard. Neither path consumes queued results.
 */
let aethermoorRoleplayHandoffsPaused = readAethermoorHandoffsPaused();
let aethermoorInjectedHandoff = null;
function aethermoorTechnicalMessage(chat) {
    if (!Array.isArray(chat)) return false;
    const index = findLastUserMessage(chat);
    const text = chat[index]?.mes;

    return typeof text === 'string' &&
        /(?:^|\n)\s*(?:##\s*)?CODE COPY\s*:/i.test(text);
}

function turnPositionForChat(chat, userIndex) {
    if (!Array.isArray(chat) || !Number.isInteger(userIndex) || userIndex < 0) {
        return null;
    }

    return chat
        .slice(0, userIndex)
        .filter(item => item?.is_system !== true)
        .length;
}

function lastTurnSnapshotMatches(
    snapshot,
    turnPosition,
    userIndex,
    userHash = null,
    allowHashMismatch = false
) {
    if (!snapshot) return false;
    const positionMatches =
        turnPosition !== null && Number.isInteger(snapshot.turnPosition)
            ? snapshot.turnPosition === turnPosition
            : userIndex >= 0 && snapshot.userIndex === userIndex;

    if (!positionMatches) return false;
    if (
        !allowHashMismatch &&
        snapshot.userHash != null &&
        userHash !== null &&
        snapshot.userHash !== userHash
    ) {
        return false;
    }
    return true;
}

function getPendingAethermoorHandoffs(
    turnPosition = null,
    userIndex = -1,
    userHash = null,
    allowHashMismatch = false
) {
    const context = getContext();
    const metadata = context.chatMetadata;
    const stored = metadata?.[AETHERMOOR_METADATA_KEY];

    if (!stored) {
        return {
            metadata,
            entries: []
        };
    }

    const queue = migrateAethermoorHandoffs(stored);
    const snapshot = stored.lastTurnHandoff;

    // If the user is swiping, regenerating, or continuing the same turn,
    // restore the locked handoff entries from metadata whether the previous
    // reply was interrupted or completed.
    if (
        lastTurnSnapshotMatches(
            snapshot,
            turnPosition,
            userIndex,
            userHash,
            allowHashMismatch
        ) &&
        Array.isArray(snapshot.entries) &&
        snapshot.entries.length > 0
    ) {

        const seen = new Set(queue.map(entry => entry.id));
        const restored = [
            ...snapshot.entries.filter(entry => !seen.has(entry.id)),
            ...queue
        ];
        return {
            metadata,
            entries: clone(restored)
        };
    }

    return {
        metadata,
        entries: queue
    };
}

/*
 * HANDOFF COMPOSER
 *
 * Single assembly point for the per-reply mechanics memo. The interceptor
 * produces candidate entries; this function classifies them, resolves
 * conflicts, orders sections, and emits one document. Design rules:
 * - Locked engine-result entries (combat, discovery, rumor_arrival,
 *   achievement) are FACT packets: they pass through untouched.
 * - Recomposable context (state, name kit, revocations) is composed fresh
 *   every turn; a swipe re-runs the composer but locked entries survive
 *   via lastTurnHandoff, so nothing engine-owned is lost or re-rolled.
 * - Swap-slots: positions where two packets compete and code picks one.
 *   Currently: NO_QUESTS vs a work event (QUEST FOUND / OFFER / RUMOR).
 * - Combat override: combat FACTs lead; scene-setting DIRECTIVE packets
 *   (shop menus, naming requests, theme requests, NPC profiles) are
 *   dropped for that reply. Facts always survive.
 */

const NAME_LEDGER_ROWS = 2;

/*
 * HANDOFF COMPOSER — three layers.
 *
 * STANDING RULES are composed fresh each turn (extension-voiced world
 * physics, never per-packet prohibitions). ACTIVE EVENTS are locked
 * engine facts that pass through untouched. STEPS are this turn's ordered
 * recipe (one-shot packets; consumed with the handoff). REFERENCE is
 * lookup material shipped only when the location warrants it.
 *
 * The combat-routing rule and the civilian expense standard moved into
 * the standing rules / reference layers respectively, so their old
 * per-turn entries are no longer pushed by the interceptor.
 */
const COMPOSER_EVENT_TYPES = new Set([
    'combat',
    'discovery',
    'rumor_arrival',
    'achievement'
]);

const COMPOSER_STEP_TYPES = new Set([
    'zone_spine_request',
    'regional_identity_request',
    'cosmetic_naming',
    'instance_theme_request',
    'quest_context',
    'quest_delivery_context',
    'shop_briefing'
]);

const STEP_DEFAULT_TITLES = {
    zone_spine_request: 'GENERATE REGIONAL STORY SPINE',
    regional_identity_request: 'ESTABLISH REGIONAL IDENTITY',
    cosmetic_naming: 'NAME REGIONAL STOCK',
    instance_theme_request: 'NAME THIS INSTANCE',
    quest_context: 'ACTIVE QUEST OBJECTIVE HERE',
    quest_delivery_context: 'QUEST CARGO READY FOR HANDOVER',
    shop_briefing: 'SHOP MENU BRIEFING',
    rumor_arrival: 'RUMOR ARRIVAL',
    achievement: 'ACHIEVEMENT UNLOCKED',
    combat: 'COMBAT RESULT',
    discovery: 'ENGINE EVENT'
};

/*
 * Chronological steps describe actual events and preparation requests.
 * The absence of an event is not itself an event. Standing mechanical
 * boundaries apply independently of whether a quest was offered.
 */
function buildChronologicalSteps(orderedEntries) {
    const built = [];

    for (let i = 0; i < orderedEntries.length; i++) {
        const entry = orderedEntries[i];

        if (entry.type === 'combat' && entry.battlePacket && entry.aftermathPacket) {
            const loc = entry.location
                ? String(entry.location).toUpperCase()
                : null;
            built.push({
                title: loc
                    ? `FIGHT AT ${loc} (COMPLETED)`
                    : 'FIGHT (COMPLETED)',
                body: entry.battlePacket
            });
            built.push({
                title: loc
                    ? `FIGHT AFTERMATH & SYSTEM CARDS (AT ${loc})`
                    : 'FIGHT AFTERMATH & SYSTEM CARDS',
                body: entry.aftermathPacket
            });
            continue;
        }

        // Bundle consecutive achievement unlocks onto the triggering step
        // right before them (e.g., Gear Equipped + Proper Kit / First Keystone).
        if (entry.type === 'achievement') {
            const combined = [];
            const seenIds = new Set();
            const rawPackets = [];
            let j = i;
            while (j < orderedEntries.length && orderedEntries[j].type === 'achievement') {
                const achEntry = orderedEntries[j];
                if (Array.isArray(achEntry.achievements) && achEntry.achievements.length > 0) {
                    for (const ach of achEntry.achievements) {
                        if (ach?.id && !seenIds.has(ach.id)) {
                            seenIds.add(ach.id);
                            combined.push(ach);
                        }
                    }
                } else if (achEntry.packet) {
                    rawPackets.push(achEntry.packet);
                }
                j++;
            }
            i = j - 1;

            const achBody = combined.length > 0
                ? [
                    'Display this exact System Achievement HTML card verbatim (visible to Q’tik and Tansy, not ordinary NPCs):',
                    achievementUnlockedCardHtml(combined),
                    'All listed rewards — stat bonuses, permanent privileges ' +
                        'and one-time supplies — are already applied to saved state.'
                ].join('\n')
                : rawPackets.join('\n\n');

            const prev = built.at(-1);
            const isCombatAch = Boolean(entry.encounterId);
            const canAttachToPrev =
                prev &&
                (!isCombatAch || prev.isCombat === true);
            if (canAttachToPrev) {
                prev.body = `${prev.body}\n\n${achBody}`;
            } else {
                built.push({
                    title: 'ACHIEVEMENT UNLOCKED',
                    body: achBody
                });
            }
            continue;
        }

        // Bundle a move entry with an immediately following spotted encounter.
        const next = orderedEntries[i + 1];
        if (
            entry.subtype === 'move' &&
            next?.subtype === 'encounter_spotted'
        ) {
            const moveTitle = entry.stepTitle || 'MOVEMENT';
            built.push({
                title: `${moveTitle} & ENCOUNTER SPOTTED`,
                body: `${entry.packet}\n\n${next.packet}`
            });
            i++;
            continue;
        }

        const title =
            entry.stepTitle ||
            (entry.pendingWorkReveal
                ? (/\bQUEST FOUND!/.test(entry.packet || '') ? 'LOCAL WORK OFFER' : 'LOCAL RUMOR HEARD')
                : STEP_DEFAULT_TITLES[entry.type] || entry.type.toUpperCase());

        built.push({
            title,
            body: entry.packet,
            ...(entry.type === 'combat' ? { isCombat: true } : {})
        });
    }

    return built;
}

function composeAethermoorMemo(entries, state = null) {
    const candidates = Array.isArray(entries) ? entries.slice() : [];
    const hasCombat = candidates.some(entry => entry.type === 'combat');

    // Combat recaps take priority over optional scene preparation.
    // Omitted requests remain eligible on the next suitable reply.
    // Never discard locked results or established continuity.
    if (hasCombat) {
        const deferTypes = new Set([
            'zone_spine_request', 'cosmetic_naming',
            'instance_theme_request', 'shop_briefing',
            'npc_introduction_context', 'gm_proposal_context',
            'regional_identity_request', 'regional_identity_context'
        ]);
        for (let i = candidates.length - 1; i >= 0; i--) {
            if (deferTypes.has(candidates[i].type)) candidates.splice(i, 1);
        }
    }
    const isLockedResult = entry =>
        COMPOSER_EVENT_TYPES.has(entry.type) ||
        Boolean(entry.pendingWorkReveal);

    // Preserve exact chronological order from handoffQueue (no type-sorting).
    const locked = candidates.filter(isLockedResult);
    const ordinary = candidates.filter(
        entry =>
            !isLockedResult(entry) &&
            COMPOSER_STEP_TYPES.has(entry.type)
    );
    const reference = candidates.filter(
        entry =>
            !isLockedResult(entry) &&
            !COMPOSER_STEP_TYPES.has(entry.type)
    );

    const steps = buildChronologicalSteps([...locked, ...ordinary]);
    const sections = [];

    sections.push([
        '## AETHERMOOR MECHANICS',
        '- This handoff records the crew’s mechanical circumstances and results. It is not an exhaustive description of the surrounding world or its inhabitants.',
        '- The Narrator owns the wider fiction. Other inhabitants and Immortals pursue their own lives and adventures independently of the crew’s mechanical events.',
        '- FICTIONAL CONTINUITY: Established fiction takes precedence over procedural suggestions, archetypes, generic descriptions and illustrative examples. Preserve established identities, appearances, relationships, motives, knowledge, memories and prior events. Interpret new mechanical results through that continuity. Never rewrite established fiction merely to accommodate a generated encounter or mechanical classification.',
        '- Mechanical state describes gameplay, not necessarily the fictional circumstances surrounding it. A new encounter need not introduce new individuals. Spotted means mechanical combat awaits player engagement; it establishes nothing about awareness, surprise, recognition or prior hostility. Defeat need not mean death. Preserve engine-owned outcomes while portraying their fictional meaning consistently.',
        '- The extension owns the crew’s XP, silver balance, equipment, combat, rewards, registered discoveries, quest progression and map movement. Preserve its established results. Background fiction does not alter these mechanics.',
        '- Asking about work does not generate a job. Never invent an unsolicited assignment, bounty, contract or promised compensation for the crew. New tracked work requires an engine offer or an accepted GM proposal.',
        '- Preserve distinct quest objectives and completion conditions. The player decides whether to accept or decline offers. The System pays registered rewards invisibly; ordinary NPCs cannot see System cards or administer their payouts.',
        '- Resolve fights involving the crew through the encounter system. Use REQUEST_ENCOUNTER for new fictional confrontations only when that tool is available. Other people’s independent battles are ordinary fiction.',
        '- Equipment, combat consumables, lodging and Aether-Net transactions use engine prices and UI payment. Price civilian commerce according to the Civilian Silver Standard and report purchases through EXPENSE.',
        '- AETHER-NET REGIONAL BOARDS: If the crew searches Aether-Net or asks brokers/travelers for regions matching a vibe or prompt, index real, player-charted regions across this 300-years-post-Calamity continent (never portals, off-world planets, or sci-fi breaks). Translate any out-of-genre prompt (e.g. "Mars, aliens") into its nearest authentic post-Calamity Aethermoor match and give a region name, main settlement name, local vibe, rough distance, and compass bearing—without starting travel, proposing a quest, or breaking setting.',
        '- Put all AETHERMOOR reports inside the page footer’s single <plan> block. Keep administrative instructions and reporting tags out of story prose.'
    ].join('\n'));


    if (state?.crew) {
        const statusLine = aethermoorUi.aethermoorStatusReadouts(state).map(r => {
            if (r.key === 'qtik') return `<span style="color:#4ade80;">${r.text}</span>`;
            if (r.key === 'tansy') return `<span style="color:#c084fc;">${r.text}</span>`;
            return r.text;
        }).join(' | ');

        sections.push([
            '## CREW STATUS (ending state AFTER all steps below complete)',
            statusLine,
            crewLocationStatusLine(state),
            equippedKitLine(state),
            ...(() => {
                const currentEncounter = currentEncounterContextPacket(state);
                return currentEncounter ? ['', currentEncounter, ''] : [];
            })(),
            ...(hasCombat || state.encounter?.status === 'active'
                ? ["**Shadow-Veil:** Tansy's physical HP is locked at 1 and her Vitality is converted into her Shadow-Veil; while above 0, hits crack or fray the veil rather than hurting or drawing blood (only 0 shatters it and downs her)."]
                : []),
            ...(() => {
                const items = supplyEntries(state.inventory);
                const rule =
                    '*(Delta-only — never rewrite the full list. Inside `<plan>`, emit only what changed: ' +
                    '`<AETHERMOOR:SUPPLY id="short-slug">description</AETHERMOOR:SUPPLY>` to add or update one item, or ' +
                    '`<AETHERMOOR:SUPPLY id="existing-id" remove="true" />` when used up, lost, or sold.)*';
                if (items.length === 0) {
                    return [`- **Supplies:** None recorded. ${rule}`];
                }
                return [
                    `- **Supplies:** ${rule}`,
                    ...items.map(entry => `  - \`${entry.id}\`: ${entry.text}`)
                ];
            })()
        ].join('\n'));
    }

    const REFERENCE_LABELS = {
        quest_journal_context: '- Accepted Contracts',
        gm_proposal_context: '- GM TOOLS (optional)',
        economy_reference: '- Civilian Silver Standard',
        onward_roads_context: '- Roads Out of the Region',
        npc_introduction_context: '- NPC & Player Seeds',
        social_context: '- Established Locals',
        regional_identity_context: '- Regional Identity & Everyday Life',
        en_route_context: '- Long-Haul Passage (En Route)',
        instance_identity: '- Saved Instance Identity',
        zone_spine_context: '- Regional Story Spine',
        subplot_context: '- Ongoing Subplots'
    };

    if (reference.length > 0) {
        sections.push(
            '## REFERENCE (consult as the scene touches it)\n\n' +
            reference.map(entry =>
                `### ${REFERENCE_LABELS[entry.type] || entry.type.toUpperCase()}\n${entry.packet}`
            ).join('\n\n')
        );
    }

    if (steps.length > 0) {
        sections.push(
            "## TODAY'S STEPS (follow in exact chronological order; engine-locked results resolve as written)\n\n" +
            steps.map((step, index) =>
                `### STEP ${index + 1} — ${step.title}\n${step.body}`
            ).join('\n\n')
        );
    }

    return {
        text: sections.join('\n\n---\n\n'),
        keptEntries: [...locked, ...ordinary, ...reference]
    };
}

function makeAethermoorHandoffMessage(entries, state = null) {
    const { text, keptEntries } = composeAethermoorMemo(entries, state);
    return {
        keptEntries,
        message: {
            is_user: false,
            is_system: true,
            role: 'system',
            name: 'Aethermoor Mechanics',
            send_date: Date.now(),
            extra: {
                type: 'narrator'
            },
            mes:
                `${AETHERMOOR_HANDOFF_MARKER}\n` +
                text +
                `\n</aethermoor-mechanics-handoff>`
        }
    };
}

function getAssistantMessageText(data) {
    const chat = getContext().chat;
    const stablePositionAt = index =>
        Array.isArray(chat) && Number.isInteger(index) && index >= 0
            ? chat
                .slice(0, index)
                .filter(item => item?.is_system !== true)
                .length
            : null;

    const stablePositionForText = text => {
        if (!Array.isArray(chat)) return null;
        for (let index = chat.length - 1; index >= 0; index--) {
            const entry = chat[index];
            if (
                entry?.is_user !== true &&
                entry?.is_system !== true &&
                entry?.mes === text
            ) {
                return stablePositionAt(index);
            }
        }
        return null;
    };

    if (typeof data === 'number' && Array.isArray(chat)) {
        const entry = chat[data];
        if (
            entry?.is_user !== true &&
            entry?.is_system !== true &&
            typeof entry?.mes === 'string'
        ) {
            return {
                text: entry.mes,
                messageId: stablePositionAt(data)
            };
        }
    }

    const candidates = [
        data?.message,
        data
    ];

    for (const candidate of candidates) {
        if (typeof candidate === 'string') {
            return {
                text: candidate,
                messageId: stablePositionForText(candidate)
            };
        }

        if (
            candidate &&
            typeof candidate === 'object' &&
            typeof candidate.mes === 'string' &&
            candidate.is_user !== true
        ) {
            return {
                text: candidate.mes,
                messageId:
                    stablePositionForText(candidate.mes) ??
                    candidate.messageId ??
                    candidate.id ??
                    null
            };
        }
    }

    if (!Array.isArray(chat)) return null;

    for (let index = chat.length - 1; index >= 0; index--) {
        const message = chat[index];

        if (
            message?.is_user !== true &&
            message?.is_system !== true &&
            typeof message?.mes === 'string'
        ) {
            return {
                text: message.mes,
                messageId: stablePositionAt(index)
            };
        }
    }

    return null;
}

/*
 * Identify the actual saved assistant reply, not an NPC name supplied by
 * the narrator. Both received and rendered notifications for that reply
 * derive the same ID. If the reply is not in chat yet, wait for a later
 * notification rather than roll under an unstable event identity.
 *
 * This identifies an inquiry event, not a fictional person. Persistent NPC
 * recognition needs a separate, explicitly linked continuity record.
 */
/*
 * Names dealt in the ledger that appear verbatim in the assistant reply
 * are consumed and never dealt again. No GM tags are required: the
 * substring match is reliable because ledger names are unusual coined
 * spellings. Recomputing the deal is deterministic from saved state.
 */
/*
 * Background GM events belong to the selected assistant reply.
 * Never restore a whole campaign snapshot on swipe: the player may
 * already have equipped gear, traded or performed legitimate UI actions.
 *
 * Only replies authorized by a completed roleplay handoff are eligible.
 * Read the selected message again inside the serialized save queue.
 * Apply valid background events to detached state and retire their
 * authorization in the same save, preventing duplicate processing.
 */
async function commitRetainedAethermoorReply(owner) {
    return queueAethermoor(async () => {
        if (!aethermoorOwnerIsCurrent(owner)) return;

        const context = getContext();
        const metadata = owner.metadata;
        const previous = metadata[AETHERMOOR_METADATA_KEY];
        const pending = previous?.state?.pendingBackgroundReply;

        if (!pending) return;

        const chat = context.chat;
        const source = findAssistantMessageAtSlot(
            chat,
            pending.replySlot
        );

        const ordinary = (chat || []).filter(
            entry => entry?.is_system !== true
        );
        const user = ordinary[pending.replySlot - 1];
        const latestUser = findLastUserMessage(chat || []);
        const latestPosition = turnPositionForChat(chat, latestUser);

        // A retry of the original generation is not a new turn.
        if (
            !Number.isInteger(latestPosition) ||
            latestPosition <= pending.replySlot
        ) return;

        const authorized = Boolean(
            source?.entry &&
            user?.is_user === true &&
            typeof user.mes === 'string' &&
            worldHash(user.mes) === pending.userHash &&
            pending.worldSeed === owner.worldSeed
        );

        let state = clone(previous.state);
        const expenses = [];
        const supplyChanges = [];
        const missedSupplyRemovals = [];
        const rejected = [];
        let prunedGhostEncounterId = null;

        // Reconcile an unengaged GM-requested encounter against the retained reply.
        // Engaged, cleared, avoided or fled encounters are already player decisions.
        if (
            state.encounter?.status === 'spotted' &&
            state.encounter.turn === 0 &&
            state.encounter.narrativeReplySlot === pending.replySlot
        ) {
            const retainedRequest = authorized
                ? extractAethermoorQuestEvents(source.entry.mes)
                    .find(event => event.event === 'request_encounter')
                : null;

            if (!retainedRequest) {
                prunedGhostEncounterId = state.encounter.id;
                if (state.encounter.narrativeRequestId) {
                    delete state.narrativeEncounterRequests?.[state.encounter.narrativeRequestId];
                }
                state.encounter = null;
            }
        }

        // An undecided proposal belongs to the retained reply.
        // Already accepted or declined proposals are player decisions
        // and must never be undone by this reconciliation.
        const pendingProposal = state.gmQuestProposals?.pending;
        if (
            pendingProposal &&
            pendingProposal.replySlot === pending.replySlot
        ) {
            const retainedProposal = authorized
                ? extractAethermoorQuestEvents(source.entry.mes)
                    .filter(event => event.event === 'gm_proposal')
                    .at(-1)
                : null;

            if (!retainedProposal) {
                state.gmQuestProposals.pending = null;
            } else {
                const title = sanitizeProposalText(retainedProposal.title, 80);
                const pitch = sanitizeProposalText(retainedProposal.pitch, 300);
                if (title.length >= 3 && pitch.length >= 10) {
                    state.gmQuestProposals.pending = {
                        ...pendingProposal,
                        id: `${pending.zone}-${worldHash(`${title}:${pitch}`).toString(36)}`,
                        title,
                        pitch,
                        questKind: retainedProposal.questKind
                    };
                } else {
                    state.gmQuestProposals.pending = null;
                }
            }
        }

        if (authorized) {
            const text = source.entry.mes;
            const replySlot = pending.replySlot;
            const slotId =
                `slot-${replySlot}-${pending.userHash.toString(36)}`;
            const events = extractAethermoorQuestEvents(text);
            let expenseIndex = 0;

            function applyBackground(test) {
                const output = resolveBatch({
                    cases: [{ ...test, state }]
                });
                const entry = output.results[0];

                if (!entry?.ok || !entry.result?.state) {
                    rejected.push({
                        kind: test.kind,
                        error: entry?.error || 'Invalid background event'
                    });
                    return null;
                }

                state = entry.result.state;
                return entry.result;
            }

            for (const event of events) {
                switch (event.event) {
                    case 'expense': {
                        expenseIndex++;
                        const result = applyBackground({
                            kind: 'currency',
                            action: 'spend',
                            amount: event.amount,
                            reason: event.reason,
                            clampToPurse: false,
                            stepId: `${slotId}:exp:${expenseIndex}`
                        });
                        if (result?.created && result.amount > 0) {
                            expenses.push({
                                amount: result.amount,
                                reason: event.reason
                            });
                        }
                        break;
                    }

                    case 'supply': {
                        const manualIds = Array.isArray(pending.manualSupplyIds)
                            ? pending.manualSupplyIds
                            : [];
                        if (manualIds.includes(event.id)) break;

                        const result = applyBackground({
                            kind: 'supplies',
                            action: event.action,
                            id: event.id,
                            ...(event.text !== undefined ? { text: event.text } : {})
                        });
                        if (result?.change === 'added') {
                            supplyChanges.push(`+${result.id}`);
                        } else if (result?.change === 'updated') {
                            supplyChanges.push(`~${result.id}`);
                        } else if (result?.change === 'removed') {
                            supplyChanges.push(`−${result.id}`);
                        } else if (result?.change === 'missing') {
                            missedSupplyRemovals.push(result.id);
                        }
                        break;
                    }

                    case 'cast':
                        if (
                            state.zone === pending.zone &&
                            state.currentLocationId === pending.locationId
                        ) {
                            applyBackground({
                                kind: 'cast',
                                npcName: event.name,
                                role: event.role,
                                text: event.text,
                                replySlot
                            });
                        }
                        break;

                    case 'subplot':
                        if (state.zone === pending.zone) {
                            applyBackground({
                                kind: 'subplot',
                                id: event.id,
                                status: event.status,
                                text: event.text,
                                replySlot
                            });
                        }
                        break;

                    case 'spine_log':
                        if (state.zone === pending.zone) {
                            applyBackground({
                                kind: 'spine_log',
                                log: event.log,
                                replySlot
                            });
                        }
                        break;
                }
            }

            // Burn the actual spelling used, not its masculine partner.
            // Ignore technical examples and private planning text.
            const prose = aethermoorNonCodeText(text)
                .replace(/<plan\b[^>]*>[\s\S]*?<\/plan>/gi, '');

            const names = [...new Set(
                (pending.nameRows || [])
                    .flatMap(row => [row.masc, row.fem])
                    .filter(name =>
                        typeof name === 'string' &&
                        /^[A-Za-z]+$/.test(name) &&
                        new RegExp(`\\b${name}\\b`, 'i').test(prose)
                    )
            )];

            if (names.length > 0) {
                applyBackground({ kind: 'burn_names', names });
            }
        }

        // A deleted or replaced source also retires its authorization.
        delete state.pendingBackgroundReply;

        if (!aethermoorOwnerIsCurrent(owner)) return;

        const next = {
            ...previous,
            revision: previous.revision + 1,
            state
        };

        if (prunedGhostEncounterId) {
            next.handoffQueue = migrateAethermoorHandoffs(previous).filter(
                entry => !(
                    entry.subtype === 'encounter_spotted' &&
                    entry.encounterId === prunedGhostEncounterId
                )
            );
            if (Array.isArray(next.lastTurnHandoff?.entries)) {
                next.lastTurnHandoff = {
                    ...clone(next.lastTurnHandoff),
                    entries: next.lastTurnHandoff.entries.filter(
                        entry => !(
                            entry.subtype === 'encounter_spotted' &&
                            entry.encounterId === prunedGhostEncounterId
                        )
                    )
                };
            }
        }

        metadata[AETHERMOOR_METADATA_KEY] = next;

        try {
            await context.saveMetadata();
        } catch (error) {
            if (metadata[AETHERMOOR_METADATA_KEY] === next) {
                metadata[AETHERMOOR_METADATA_KEY] = previous;
            }
            throw error;
        }

        if (!aethermoorOwnerIsCurrent(owner)) return;

        for (const expense of expenses) {
            globalThis.toastr?.info(
                `Spent ${expense.amount}s: ${expense.reason}`,
                'Aethermoor'
            );
        }

        if (supplyChanges.length > 0) {
            globalThis.toastr?.info(
                `Supplies updated: ${supplyChanges.join(', ')}`,
                'Aethermoor'
            );
        }

        if (missedSupplyRemovals.length > 0) {
            globalThis.toastr?.warning(
                `Supply removal missed (not in pack): ${missedSupplyRemovals.join(', ')}`,
                'Aethermoor'
            );
        }

        for (const failure of rejected) {
            reportAethermoorError(
                new Error(failure.error),
                `Retained ${failure.kind} event rejected`,
                `background:${pending.replySlot}:${failure.kind}:${failure.error}`
            );
        }
    });
}

function socialWorkIdForAssistantMessage(message) {
    const chat = getContext().chat;

    if (!Array.isArray(chat)) return null;

    for (let index = chat.length - 1; index >= 0; index--) {
        const entry = chat[index];

        if (
            entry?.is_user !== true &&
            entry?.is_system !== true &&
            entry?.mes === message.text
        ) {
            /*
             * The private handoff is temporarily inserted into chat and
             * removed after generation. Exclude system messages from the
             * position used for identity so both notifications for this
             * reply derive the same inquiry ID.
             */
            const savedPosition = chat
                .slice(0, index)
                .filter(item => item?.is_system !== true)
                .length;

            return (
                `work-${savedPosition}-` +
                worldHash(entry.mes).toString(36)
            );
        }
    }

    return null;
}

/*
 * Stable reply-slot identity tied to the chat slot and the preceding user
 * message hash. Stays identical across swipes of the same assistant reply
 * (preventing duplicate expense deductions), while changing if the user
 * deletes the exchange and writes a different message at the same slot.
 */
function stableReplySlotIdForAssistantMessage(message) {
    const chat = getContext().chat;
    if (!Array.isArray(chat)) return null;

    for (let index = chat.length - 1; index >= 0; index--) {
        const entry = chat[index];
        if (
            entry?.is_user !== true &&
            entry?.is_system !== true &&
            entry?.mes === message.text
        ) {
            const savedPosition = chat
                .slice(0, index)
                .filter(item => item?.is_system !== true)
                .length;

            let userHash = '0';
            for (let u = index - 1; u >= 0; u--) {
                if (chat[u]?.is_system === true) continue;
                if (chat[u]?.is_user === true && typeof chat[u].mes === 'string') {
                    userHash = worldHash(chat[u].mes).toString(36);
                    break;
                }
            }

            return `slot-${savedPosition}-${userHash}`;
        }
    }

    return null;
}

function assistantReplyMetaForMessage(message) {

    const chat = getContext().chat;
    if (!Array.isArray(chat)) return null;

    for (let index = chat.length - 1; index >= 0; index--) {
        const entry = chat[index];
        if (
            entry?.is_user !== true &&
            entry?.is_system !== true &&
            entry?.mes === message.text
        ) {
            const replySlot = chat
                .slice(0, index)
                .filter(item => item?.is_system !== true)
                .length;
            const swipeId = Number.isInteger(entry.swipe_id) ? entry.swipe_id : 0;
            return { replySlot, swipeId };
        }
    }

    return null;
}

/*
 * Technical explanations and beta reports may quote packet headings or
 * protocol examples as code. Those examples are neither narration leaks
 * nor gameplay events. Detection and event extraction must inspect the
 * same text so ignoring an example cannot accidentally authorize its tags.
 *
 * Real protocol tags inside <plan> remain eligible: <plan> is not a
 * Markdown code fence. This helper changes no saved mechanics or RNG.
 */
function aethermoorNonCodeText(text) {
    if (typeof text !== 'string') return '';

    const lines = text.split(/\r?\n/);
    const output = [];
    let fenceCharacter = null;
    let fenceLength = 0;

    for (const line of lines) {
        const fence = line.match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);

        if (fenceCharacter) {
            if (
                fence &&
                fence[1][0] === fenceCharacter &&
                fence[1].length >= fenceLength &&
                fence[2].trim() === ''
            ) {
                fenceCharacter = null;
                fenceLength = 0;
            }

            output.push('');
            continue;
        }

        if (fence) {
            fenceCharacter = fence[1][0];
            fenceLength = fence[1].length;
            output.push('');
            continue;
        }

        output.push(line);
    }

    // Inline code examples are also explanatory text, not event reports.
    return output.join('\n').replace(/(`+)[^`\n]*?\1/g, '');
}

function extractAethermoorQuestEvents(text) {
    if (typeof text !== 'string') return [];
    text = aethermoorNonCodeText(text);
    const events = [];

    /*
     * A work check is a report of an already narrated interaction.
     * Require it inside the disposable plan block, not in story prose.
     */
    for (const plan of text.matchAll(/<plan\b[^>]*>([\s\S]*?)<\/plan>/gi)) {
        const foeNamesPattern =
            /<AETHERMOOR:FOE_NAMES\s+encounter=["']?([A-Za-z0-9._:-]+)["']?\s*>([\s\S]*?)<\/AETHERMOOR:FOE_NAMES>/g;

        for (const match of plan[1].matchAll(foeNamesPattern)) {
            try {
                events.push({
                    event: 'foe_names',
                    encounterId: match[1],
                    names: JSON.parse(match[2].trim())
                });
            } catch (error) {
                console.warn('[Aethermoor] Optional opponent naming skipped', error);
            }
        }

        const themePattern =
            /<AETHERMOOR:INSTANCE_THEME\s+instance=["']?([A-Za-z0-9._:-]+)["']?\s*>([\s\S]*?)<\/AETHERMOOR:INSTANCE_THEME>/g;

        for (const match of plan[1].matchAll(themePattern)) {
            try {
                events.push({
                    event: 'instance_theme',
                    instanceId: match[1],
                    names: JSON.parse(match[2].trim())
                });
            } catch (error) {
                reportAethermoorError(
                    error,
                    'Instance theme JSON rejected',
                    `theme-json:${worldHash(text)}:${match.index}`
                );
            }
        }

        const namingPattern =
            /<AETHERMOOR:STOCK_NAMES\s+zone=["']?([1-9]\d*)["']?\s*>([\s\S]*?)<\/AETHERMOOR:STOCK_NAMES>/g;

        for (const match of plan[1].matchAll(namingPattern)) {
            try {
                events.push({
                    event: 'stock_names',
                    zone: Number(match[1]),
                    names: JSON.parse(match[2].trim())
                });

            } catch (error) {
                reportAethermoorError(
                    error,
                    'Stock names JSON rejected',
                    `stock-json:${worldHash(text)}:${match.index}`
                );
            }
        }

        const spinePattern =
            /<AETHERMOOR:ZONE_SPINE\s+zone=["']?([1-9]\d*)["']?\s*>([\s\S]*?)<\/AETHERMOOR:ZONE_SPINE>/g;

        for (const match of plan[1].matchAll(spinePattern)) {
            try {
                events.push({
                    event: 'zone_spine',
                    zone: Number(match[1]),
                    spine: JSON.parse(match[2].trim())
                });
            } catch (error) {
                reportAethermoorError(
                    error,
                    'Zone spine JSON rejected',
                    `spine-json:${worldHash(text)}:${match.index}`
                );
            }
        }

        const identityPattern =
            /<AETHERMOOR:REGION_IDENTITY\s+zone=["']?([1-9]\d*)["']?\s*>([\s\S]*?)<\/AETHERMOOR:REGION_IDENTITY>/g;

        for (const match of plan[1].matchAll(identityPattern)) {
            try {
                events.push({
                    event: 'regional_identity',
                    zone: Number(match[1]),
                    identity: JSON.parse(match[2].trim())
                });
            } catch (error) {
                reportAethermoorError(
                    error,
                    'Regional identity JSON rejected',
                    `identity-json:${worldHash(text)}:${match.index}`
                );
            }
        }

        const encounterRequestPattern =
            /<AETHERMOOR:REQUEST_ENCOUNTER\s+type=["']?(normal_pack|elite)["']?\s*\/?>/g;
        for (const match of plan[1].matchAll(
            encounterRequestPattern
        )) {
            events.push({
                event: 'request_encounter',
                encounterType: match[1]
            });
        }

        const parseTagAttrs = attrText => {
            const parsed = {};
            const attrPattern =
                /\b([A-Za-z_][A-Za-z0-9_-]*)\s*=\s*(?:"([^"\r\n]*)"|'([^'\r\n]*)'|([^\s"'=<>`]+))/g;
            for (const m of String(attrText || '').matchAll(attrPattern)) {
                parsed[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
            }
            return parsed;
        };

        const proposalPattern =
            /<AETHERMOOR:PROPOSE_QUEST\b([^>]*?)\/?>/g;

        for (const match of plan[1].matchAll(proposalPattern)) {
            const attrs = parseTagAttrs(match[1]);
            const title = (attrs.title || '').trim();
            const pitch = (attrs.pitch || '').trim();
            if (title.length < 3 || pitch.length < 10) continue;
            const rawKind = (attrs.kind || 'local').toLowerCase();
            events.push({
                event: 'gm_proposal',
                questKind: rawKind === 'site' ? 'site' : 'local',
                title,
                pitch
            });
        }

        const spineLogPattern =
            /<AETHERMOOR:SPINE_LOG>([\s\S]*?)<\/AETHERMOOR:SPINE_LOG>/g;

        for (const match of plan[1].matchAll(spineLogPattern)) {
            events.push({
                event: 'spine_log',
                log: match[1].trim()
            });
        }

        const subplotPattern =
            /<AETHERMOOR:SUBPLOT\b([^>]*?)>([\s\S]*?)<\/AETHERMOOR:SUBPLOT>/g;

        for (const match of plan[1].matchAll(subplotPattern)) {
            const attrs = parseTagAttrs(match[1]);
            const id = (attrs.id || '').trim();
            const status = (attrs.status || '').toLowerCase();
            if (
                !/^[A-Za-z0-9._:-]+$/.test(id) ||
                !['active', 'resolved'].includes(status)
            ) {
                continue;
            }
            events.push({
                event: 'subplot',
                id,
                status,
                text: match[2].trim()
            });
        }

        const castPattern =
            /<AETHERMOOR:NPC\b([^>]*?)>([\s\S]*?)<\/AETHERMOOR:NPC>/g;

        for (const match of plan[1].matchAll(castPattern)) {
            const attrs = parseTagAttrs(match[1]);
            const name = (attrs.name || '').trim();
            const role = (attrs.role || '').trim();
            if (name.length < 2 || role.length < 3) continue;
            events.push({
                event: 'cast',
                name,
                role,
                text: match[2].trim()
            });
        }

        const supplyPattern =
            /<AETHERMOOR:SUPPLY\b([^>]*?)(?:\/>|>(?:([^<]*)<\/AETHERMOOR:SUPPLY>)?)/gi;

        for (const match of plan[1].matchAll(supplyPattern)) {
            const attrs = parseTagAttrs(match[1]);
            const id = normalizeSupplyId(attrs.id);
            if (!id) continue;

            const isRemove =
                ['true', '1', 'yes'].includes(String(attrs.remove || '').toLowerCase()) ||
                String(attrs.action || '').toLowerCase() === 'remove';

            if (isRemove) {
                events.push({
                    event: 'supply',
                    action: 'remove',
                    id
                });
            } else {
                const text = sanitizeSupplyText(match[2] ?? attrs.text ?? '');
                if (text.length > 0) {
                    events.push({
                        event: 'supply',
                        action: 'set',
                        id,
                        text
                    });
                }
            }
        }

        const legacySuppliesPattern =
            /<AETHERMOOR:SUPPLIES>([\s\S]*?)<\/AETHERMOOR:SUPPLIES>/gi;

        for (const match of plan[1].matchAll(legacySuppliesPattern)) {
            events.push({
                event: 'legacy_supplies',
                supplies: match[1].trim()
            });
        }

        const expensePattern =
            /<AETHERMOOR:EXPENSE\b([^>]*?)\/?>/gi;

        for (const match of plan[1].matchAll(expensePattern)) {
            const attrs = parseTagAttrs(match[1]);
            const amountMatch = /^([1-9]\d*)s?$/i.exec((attrs.amount || '').trim());
            if (!amountMatch || !Number.isSafeInteger(Number(amountMatch[1]))) {
                events.push({
                    event: 'malformed_expense',
                    raw: match[0].slice(0, 120)
                });
                continue;
            }
            const reason = (attrs.reason || '').trim().slice(0, 120);
            events.push({
                event: 'expense',
                amount: Number(amountMatch[1]),
                reason: reason.length > 0 ? reason : 'Civilian expense'
            });
        }

        const curioNamePattern =
            /<AETHERMOOR:CURIO_NAME\s+id=["']?([A-Za-z0-9._:-]+)["']?\s*>([\s\S]*?)<\/AETHERMOOR:CURIO_NAME>/g;

        for (const match of plan[1].matchAll(curioNamePattern)) {
            events.push({
                event: 'curio_name',
                curioId: match[1],
                name: match[2].trim()
            });
        }

        const questLabelPattern =
            /<AETHERMOOR:QUEST_LABEL\s+id=["']?([A-Za-z0-9._:-]+)["']?\s*>([\s\S]*?)<\/AETHERMOOR:QUEST_LABEL>/g;

        for (const match of plan[1].matchAll(questLabelPattern)) {
            try {
                events.push({
                    event: 'quest_label',
                    questId: match[1],
                    label: JSON.parse(match[2].trim())
                });
            } catch (error) {
                reportAethermoorError(
                    error,
                    'Quest label JSON rejected',
                    `quest-label-json:${worldHash(text)}:${match.index}`
                );
            }
        }
    }

    // Discovery and delivery obey the same protocol boundary as
    // other assistant events. Story prose is never a command.
    const questProtocolText = [...text.matchAll(
        /<plan\b[^>]*>([\s\S]*?)<\/plan>/gi
    )].map(match => match[1]).join('\n');

    const foundPattern =
        /<AETHERMOOR:FOUND\s+quest_item=["']?([A-Za-z0-9._:-]+)["']?\s*\/?>/g;

    for (const match of questProtocolText.matchAll(foundPattern)) {
        events.push({
            event: 'found',
            questItemId: match[1]
        });
    }

    const deliveredPattern =
        /<AETHERMOOR:DELIVERED\s+quest_id=["']?([A-Za-z0-9._:-]+)["']?\s*\/?>/g;

    for (const match of questProtocolText.matchAll(deliveredPattern)) {
        events.push({
            event: 'delivered',
            questId: match[1],
            index: match.index
        });
    }

    const deliveryEvents = events
        .filter(event => event.event === 'delivered')
        .map(event => ({
            ...event,
            index: Number.MAX_SAFE_INTEGER
        }));

    const itemEvents = events.filter(
        event => event.event !== 'delivered'
    );

    return [...itemEvents, ...deliveryEvents].map(
        ({ index: _index, ...event }) => event
    );
}

/*
 * MESSAGE_RECEIVED and CHARACTER_MESSAGE_RENDERED both fire for the same
 * assistant reply. Process each reply's protocol tags exactly once; a
 * second notification for identical text is a duplicate, not a new event.
 */
const processedAssistantEventsByChat = new WeakMap();

async function processAethermoorAssistantEvents(data) {
    const owner = captureAethermoorOwner();
    if (!owner.metadata || owner.worldSeed === null) return;

    const message = getAssistantMessageText(data);
    if (!message) return;

    const replyMeta = assistantReplyMetaForMessage(message);
    if (!replyMeta) return;

    let processedAssistantEventKeys =
        processedAssistantEventsByChat.get(owner.metadata);

    if (!processedAssistantEventKeys) {
        processedAssistantEventKeys = new Set();
        processedAssistantEventsByChat.set(
            owner.metadata,
            processedAssistantEventKeys
        );
    }

    const dedupeKey =
        `${owner.worldSeed}:${replyMeta.replySlot}:` +
        `${replyMeta.swipeId}:${worldHash(message.text)}`;

    if (processedAssistantEventKeys.has(dedupeKey)) return;

    processedAssistantEventKeys.add(dedupeKey);
    if (processedAssistantEventKeys.size > 50) {
        processedAssistantEventKeys.delete(
            processedAssistantEventKeys.values().next().value
        );
    }

    /*
     * Leak detection is intentionally disabled. The handoff contains
     * authorized scene facts and instructions; matching its wording is
     * not evidence that secret information was exposed. Keep the detector
     * helpers below for possible future use. The Narration Recorder is the
     * diagnostic source when an actual exposure is suspected.
     */

    // Background changes are committed from the retained reply
    // before the next ordinary generation, never from a discarded swipe.
    const deferredKinds = new Set([
        'expense',
        'malformed_expense',
        'supply',
        'legacy_supplies',
        'cast',
        'subplot',
        'spine_log'
    ]);

    // Worldbuilding belongs to the generation that requested it.
    // Capture its authorization before asynchronous event processing.
    const identityHandoff = aethermoorInjectedHandoff;
    const allEvents = extractAethermoorQuestEvents(message.text);

    // Read-only preview toast so you immediately know whether deferred
    // charges and supply deltas were parsed cleanly for the next turn.
    const previewState = owner.metadata?.[AETHERMOOR_METADATA_KEY]?.state;
    const previewExpenses = allEvents.filter(event => event.event === 'expense');
    const malformedExpenses = allEvents.filter(event => event.event === 'malformed_expense');
    const previewSupplies = allEvents.filter(event => event.event === 'supply');
    const legacySupplies = allEvents.filter(event => event.event === 'legacy_supplies');

    const previewParts = [];
    let previewWarning = false;

    if (previewExpenses.length > 0) {
        const total = previewExpenses.reduce((sum, entry) => sum + entry.amount, 0);
        const purse = Number(previewState?.crew?.purse ?? 0);
        const label = previewExpenses.length === 1
            ? previewExpenses[0].reason.slice(0, 50) +
              (previewExpenses[0].reason.length > 50 ? '…' : '')
            : `${previewExpenses.length} purchases`;

        if (total > purse) {
            previewWarning = true;
            previewParts.push(`−${total}s (${label}) [exceeds ${purse}s purse!]`);
        } else {
            previewParts.push(`−${total}s (${label})`);
        }
    }

    if (previewSupplies.length > 0) {
        const knownIds = new Set(
            supplyEntries(previewState?.inventory).map(entry => entry.id)
        );
        const supplyTokens = [];

        for (const entry of previewSupplies) {
            if (entry.action === 'remove') {
                if (knownIds.has(entry.id)) {
                    knownIds.delete(entry.id);
                    supplyTokens.push(`−${entry.id}`);
                } else {
                    previewWarning = true;
                    supplyTokens.push(`−${entry.id} [not in pack]`);
                }
            } else if (knownIds.has(entry.id)) {
                supplyTokens.push(`~${entry.id}`);
            } else {
                knownIds.add(entry.id);
                supplyTokens.push(`+${entry.id}`);
            }
        }

        if (supplyTokens.length > 0) {
            previewParts.push(`Supplies: ${supplyTokens.join(', ')}`);
        }
    }

    if (previewParts.length > 0) {
        globalThis.toastr?.[previewWarning ? 'warning' : 'info'](
            previewParts.join(' · '),
            'Aethermoor · Next Turn'
        );
    }

    if (malformedExpenses.length > 0) {
        globalThis.toastr?.warning(
            `Ignored invalid EXPENSE tag (will not charge): ${malformedExpenses[0].raw}`,
            'Aethermoor'
        );
    }

    if (legacySupplies.length > 0 && previewSupplies.length === 0) {
        globalThis.toastr?.warning(
            'GM used retired <AETHERMOOR:SUPPLIES> tag — ignored to protect your pack. Swipe or edit in Inventory.',
            'Aethermoor'
        );
    }

    const rawEvents = allEvents.filter(event => !deferredKinds.has(event.event));
    if (rawEvents.length === 0) return;

    // Process quest_label first (before burning names or handoff consumption)
    // so offered contract popups always display the GM-authored title.
    const events = [
        ...rawEvents.filter(e => e.event === 'quest_label'),
        ...rawEvents.filter(e => e.event !== 'quest_label')
    ];
    const replySlot = replyMeta.replySlot;
    const slotArg = { replySlot };

    let expenseIndex = 0;

    for (const event of events) {
        if (!aethermoorOwnerIsCurrent(owner)) return;

        const retained = findAssistantMessageAtSlot(
            getContext().chat,
            replySlot
        );

        if (
            !retained ||
            retained.swipeId !== replyMeta.swipeId ||
            retained.entry.mes !== message.text
        ) {
            return;
        }

        try {
            let result;
            if (event.event === 'request_encounter') {
                const messageId =
                    socialWorkIdForAssistantMessage(message);

                assert(
                    messageId,
                    'Narrative encounter request awaits a saved assistant message'
                );

                result = await runStoredMechanic({
                    cases: [{
                        name: 'assistant_narrative_encounter_request',
                        kind: 'encounter_request',
                        action: 'request',
                        socialId: messageId,
                        encounterType: event.encounterType,
                        ...slotArg,
                        swipeId: replyMeta.swipeId
                    }]
                }, owner);

                if (result?.results?.[0]?.result?.created === true) {
                    const label = event.encounterType === 'elite'
                        ? 'an Elite'
                        : 'a Normal Pack';
                    globalThis.toastr?.info(
                        `GM triggered ${label} encounter (spotted).`,
                        'Aethermoor'
                    );
                }
            } else if (event.event === 'expense') {
                const slotId = stableReplySlotIdForAssistantMessage(message);
                if (!slotId) continue;

                expenseIndex += 1;
                const clampedAmount = event.amount;
                result = await runStoredMechanic({
                    cases: [{
                        name: 'assistant_civilian_expense',
                        kind: 'currency',
                        action: 'spend',
                        amount: clampedAmount,
                        reason: event.reason,
                        clampToPurse: false,
                        stepId: `${slotId}:exp:${expenseIndex}`
                    }]
                });

                const spentResult = result?.results?.[0]?.result;
                if (spentResult?.created === true && spentResult.amount > 0) {
                    globalThis.toastr?.info(
                        `Spent ${spentResult.amount}s: ${event.reason}`,
                        'Aethermoor'
                    );
                }

            } else if (event.event === 'gm_proposal') {
                const proposalId = socialWorkIdForAssistantMessage(message);
                result = await runStoredMechanic({
                    cases: [{
                        name: 'assistant_gm_quest_proposal',
                        kind: 'gm_proposal',
                        action: 'propose',
                        questKind: event.questKind,
                        title: event.title,
                        pitch: event.pitch,
                        ...slotArg,
                        ...(proposalId
                            ? { proposalStepId: proposalId }
                            : {})
                    }]
                }, owner);
                if (result?.results?.[0]?.result?.created !== false) {
                    globalThis.toastr?.info(
                        `GM proposed a quest: ${event.title} — awaiting your decision (World tab).`,
                        'Aethermoor'
                    );
                }
            } else if (event.event === 'subplot') {
                result = await runStoredMechanic({
                    cases: [{
                        name: 'assistant_subplot_update',
                        kind: 'subplot',
                        id: event.id,
                        status: event.status,
                        text: event.text,
                        ...slotArg
                    }]
                }, owner);
            } else if (event.event === 'cast') {
                result = await runStoredMechanic({
                    cases: [{
                        name: 'assistant_cast_pin',
                        kind: 'cast',
                        npcName: event.name,
                        role: event.role,
                        text: event.text,
                        ...slotArg
                    }]
                }, owner);

            } else if (event.event === 'spine_log') {
                result = await runStoredMechanic({
                    cases: [{
                        name: 'assistant_spine_log',
                        kind: 'spine_log',
                        log: event.log,
                        ...slotArg
                    }]
                }, owner);
            } else if (event.event === 'supplies') {
                result = await runStoredMechanic({
                    cases: [{
                        name: 'assistant_supplies_update',
                        kind: 'supplies',
                        supplies: event.supplies
                    }]
                }, owner);
            } else if (event.event === 'curio_name') {
                result = await runStoredMechanic({
                    cases: [{
                        name: 'assistant_curio_name',
                        kind: 'curio',
                        action: 'rename',
                        curioId: event.curioId,
                        name: event.name,
                        ...slotArg
                    }]
                }, owner);
            } else if (event.event === 'quest_label') {
                result = await runStoredMechanic({
                    cases: [{
                        name: 'assistant_quest_label',
                        kind: 'quest_label',
                        questId: event.questId,
                        label: event.label,
                        ...slotArg
                    }]
                }, owner);
            } else if (event.event === 'foe_names') {
                result = await runStoredMechanic({
                    cases: [{
                        name: 'assistant_foe_names',
                        kind: 'foe_names',
                        encounterId: event.encounterId,
                        names: event.names,
                        ...slotArg
                    }]
                }, owner);
            } else if (event.event === 'instance_theme') {
                result = await runStoredMechanic({
                    cases: [{
                        name: 'assistant_instance_theme',
                        kind: 'instance',
                        action: 'theme',
                        instanceId: event.instanceId,
                        names: event.names,
                        ...slotArg
                    }]
                }, owner);
            } else if (event.event === 'stock_names') {
                result = await runStoredMechanic({
                    cases: [{
                        name: 'assistant_cosmetic_stock_names',
                        kind: 'stock_names',
                        action: 'apply',
                        zone: event.zone,
                        names: event.names
                    }]
                }, owner);
            } else if (event.event === 'regional_identity') {
                // Like the regional spine, save descriptive worldbuilding
                // immediately. The player may remove their directions
                // before sending the next page of the interactive novel.
                if (
                    !identityHandoff ||
                    identityHandoff.metadata !== owner.metadata ||
                    identityHandoff.owner?.worldSeed !== owner.worldSeed ||
                    identityHandoff.turnPosition + 1 !== replySlot ||
                    !identityHandoff.ids.includes(
                        `regional-identity-request-${event.zone}`
                    )
                ) continue;

                result = await runStoredMechanic({
                    cases: [{
                        name: 'assistant_regional_identity',
                        kind: 'regional_identity',
                        zone: event.zone,
                        identity: event.identity,
                        userHash: identityHandoff.userHash,
                        isSwipeOrRegen: identityHandoff.isSwipeOrRegen,
                        ...slotArg
                    }]
                }, owner);

            } else if (event.event === 'zone_spine') {
                result = await runStoredMechanic({
                    cases: [{
                        name: 'assistant_zone_spine',
                        kind: 'zone_spine',
                        action: 'apply',
                        zone: event.zone,
                        spine: event.spine,
                        ...slotArg
                    }]
                }, owner);

            } else if (event.event === 'delivered') {
                result = await runStoredMechanic({
                    cases: [{
                        name: 'assistant_quest_delivery',
                        kind: 'quest_delivery',
                        questId: event.questId,
                        deferCompletion: true,
                        ...(replyMeta ? { replyMeta } : {})
                    }]
                }, owner);
            } else {

                result = await runStoredMechanic({
                    cases: [{
                        name: 'assistant_quest_event',
                        kind: 'quest_event',
                        event: event.event,
                        questItemId: event.questItemId,
                        deferCompletion: true,
                        ...(replyMeta ? { replyMeta } : {})
                    }]
                }, owner);
            }

            assert(
                result?.ok === true &&
                result.results?.[0]?.ok !== false,
                result?.results?.[0]?.error ||
                    result?.error ||
                    `Assistant event ${event.event} was rejected`
            );

            console.log(
                '[Aethermoor] Accepted assistant quest event',
                { messageId: message.messageId, event, result }
            );
        } catch (error) {
            reportAethermoorError(
                error,
                `Assistant event rejected (${event.event})`,
                `assistant:${worldHash(message.text)}:` +
                    `${event.event}:${JSON.stringify(event)}:` +
                    `${error instanceof Error ? error.message : String(error)}`
            );
        }
    }

    // Name consumption also belongs to the retained reply.
}

function findLastUserMessage(chat) {
    for (let index = chat.length - 1; index >= 0; index--) {
        if (chat[index]?.is_user) return index;
    }

    return -1;
}

function assistantEntryFullText(entry) {
    if (!entry || typeof entry !== 'object') return '';
    const body = typeof entry.mes === 'string' ? entry.mes : '';
    const reasoning = typeof entry.extra?.reasoning === 'string'
        ? entry.extra.reasoning
        : '';
    return reasoning ? `${body}\n${reasoning}` : body;
}

function findPreviousAssistantMessage(chat, beforeIndex) {
    if (!Array.isArray(chat)) return null;
    const start = Number.isInteger(beforeIndex) && beforeIndex >= 0
        ? beforeIndex - 1
        : chat.length - 1;

    for (let index = start; index >= 0; index--) {
        const entry = chat[index];
        if (entry?.is_system === true) continue;
        if (entry?.is_user === true) return null;
        if (typeof entry?.mes === 'string') {
            const replySlot = chat
                .slice(0, index)
                .filter(item => item?.is_system !== true)
                .length;
            return {
                entry,
                replySlot,
                swipeId: Number.isInteger(entry.swipe_id) ? entry.swipe_id : 0,
                text: assistantEntryFullText(entry)
            };
        }
    }

    return null;
}

function findAssistantMessageAtSlot(chat, targetSlot) {
    if (!Array.isArray(chat) || !Number.isInteger(targetSlot) || targetSlot < 0) {
        return null;
    }

    let slot = 0;
    for (let index = 0; index < chat.length; index++) {
        const entry = chat[index];
        if (entry?.is_system === true) continue;
        if (slot === targetSlot) {
            if (entry?.is_user === true || typeof entry?.mes !== 'string') {
                return null;
            }
            return {
                entry,
                replySlot: slot,
                swipeId: Number.isInteger(entry.swipe_id) ? entry.swipe_id : 0,
                text: assistantEntryFullText(entry)
            };
        }
        slot++;
    }

    return null;
}

function retainedQuestEventExists(chat, pending) {
    if (!Array.isArray(chat) || !pending?.id) return false;

    const slot = pending.replyMeta?.replySlot;
    const source = Number.isInteger(slot)
        ? findAssistantMessageAtSlot(chat, slot)
        : findPreviousAssistantMessage(chat, findLastUserMessage(chat));

    if (!source?.entry || source.entry.is_system === true) return false;

    // Use the same visible message body that originally supplied
    // the event. A swipe ID alone does not prove it still exists.
    const events = extractAethermoorQuestEvents(source.entry.mes);

    return events.some(event =>
        pending.kind === 'quest_delivery'
            ? event.event === 'delivered' &&
                event.questId === pending.questId
            : event.event === 'found' &&
                event.questItemId === pending.questItemId
    );
}

function removeAethermoorHandoffFromChat(chat, message) {
    if (!Array.isArray(chat) || !message) return;
    const index = chat.indexOf(message);
    if (index >= 0) {
        chat.splice(index, 1);
    }
}

const AETHERMOOR_MOVE_COMMAND =
    /\[\s*AETHERMOOR:MOVE\s+destination="([^"]+)"\s*\]/i;

const AETHERMOOR_EXPLORE_COMMAND =
    /\[\s*AETHERMOOR:EXPLORE_REGION\s*\]/i;

const AETHERMOOR_INSTANCE_COMMAND =
    /\[\s*AETHERMOOR:INSTANCE\s+instance="([^"]+)"\s+action="([^"]+)"(?:\s+room="([^"]+)")?\s*\]/i;

function instanceCommand(instanceId, action, roomId = null) {

    return `[AETHERMOOR:INSTANCE instance="${instanceId}" ` +
        `action="${action}"` +
        (roomId ? ` room="${roomId}"` : '') +
        ']';
}

function findLatestUserInstanceMovement(chat) {
    const index = findLastUserMessage(chat);
    const text = chat[index]?.mes;

    if (typeof text !== 'string') return null;

    const prose = text
        .replace(/```[\s\S]*?```/g, '')
        .replace(/`[^`]*`/g, '');

    const match = prose.match(AETHERMOOR_INSTANCE_COMMAND);

    return match
        ? {
            index,
            text: prose,
            instanceId: match[1],
            action: match[2].toLowerCase(),
            roomId: match[3] || null
        }
        : null;
}

function findLatestUserMovement(chat) {
    for (let index = chat.length - 1; index >= 0; index--) {
        const message = chat[index];

        if (message?.is_user !== true) continue;

        if (typeof message.mes !== 'string') {
            return null;
        }

        const prose = message.mes
            .replace(/```[\s\S]*?```/g, '')
            .replace(/`[^`]*`/g, '');

        const explicitMove =
            prose.match(AETHERMOOR_MOVE_COMMAND);

        if (explicitMove) {
            return {
                index,
                text: prose,
                destinationId: explicitMove[1],
                explicit: true
            };
        }

        if (AETHERMOOR_EXPLORE_COMMAND.test(prose)) {
            return { index, text: prose, destinationId: null, explicit: true };
        }

        return null;

    }

    return null;
}

function destinationCommand(destinationId) {
    assert(
        typeof destinationId === 'string' &&
        destinationId.length > 0,
        'Movement command requires a destination ID'
    );

    return `[AETHERMOOR:MOVE destination="${destinationId}"]`;
}

function exploreRegionCommand() {
    return '[AETHERMOOR:EXPLORE_REGION]';
}

function travelStepId(message) {
    return `chat-message-${message.index}-${worldHash(message.text).toString(36)}`;
}

/*
 * The GM cannot receive a newly resolved interaction midway through its
 * reply. Give it the reporting rule before settlement conversation, then
 * supply saved results on later replies. This is read-only prompt context:
 * the assistant's tag requests a check; only the saved mechanic decides
 * whether a job exists. Apply the same delayed-handshake principle to
 * future vendor and site interactions.
 */

globalThis.aethermoorMechanicsInterceptor =
    async function (chat, _contextSize, _abort, type) {
        if (!Array.isArray(chat)) return;
        if (type === 'quiet' || type === 'impersonate' || type === 'continue') return;

        if (
            aethermoorRoleplayHandoffsPaused ||
            aethermoorTechnicalMessage(chat)
        ) {
            // Do not inject, remove, or consume saved handoffs here.
            // They remain queued for the next roleplay generation.
            return;
        }

        let movedThisTurn = false;
        let deferredCompletionNotice = null;
        const generationOwner = captureAethermoorOwner();
        if (!generationOwner.metadata || generationOwner.worldSeed === null) return;

        const activeChatMetadata = generationOwner.metadata;
        const isSwipeOrRegen = type === 'swipe' || type === 'regenerate';

        // A generation belongs to its originating campaign throughout
        // every asynchronous operation, including queued movement.
        const runGenerationMechanic = args =>
            runStoredMechanic(args, generationOwner);

        const lastUserIndex = findLastUserMessage(chat);
        const lastUserText =
            typeof chat[lastUserIndex]?.mes === 'string'
                ? chat[lastUserIndex].mes
                : '';
        const lastUserHash =
            lastUserIndex >= 0 ? worldHash(lastUserText) : null;

        /*
         * Background fiction belongs to the retained assistant reply.
         * Apply it before quest payouts, inn orders and movement, while
         * the original settlement and region are still authoritative.
         */
        if (!isSwipeOrRegen) {
            try {
                await commitRetainedAethermoorReply(generationOwner);
            } catch (error) {
                if (aethermoorOwnerIsCurrent(generationOwner)) {
                    reportAethermoorError(
                        error,
                        'Retained GM reply could not be saved. Movement was not consumed.'
                    );
                }
                if (typeof _abort === 'function') _abort(true);
                return;
            }
        }

        if (!aethermoorOwnerIsCurrent(generationOwner)) return;

        // Commit deferred assistant quest completions only if the kept assistant reply
        // actually emitted their tag; prune orphaned completions from discarded swipes.
        const preFlushState = activeChatMetadata?.[AETHERMOOR_METADATA_KEY]?.state;
        const pendingCompletions =
            !isSwipeOrRegen && Array.isArray(preFlushState?.pendingQuestCompletions)
                ? clone(preFlushState.pendingQuestCompletions)
                : [];

        if (pendingCompletions.length > 0) {
            const orphanedIds = [];
            const toFlush = [];
            const savedChat = getContext().chat;

            for (const item of pendingCompletions) {
                if (retainedQuestEventExists(savedChat, item)) {
                    toFlush.push(item);
                } else {
                    orphanedIds.push(item.id);
                }
            }

            if (orphanedIds.length > 0) {
                try {
                    await runGenerationMechanic({
                        cases: [{
                            name: 'prune_orphaned_quest_completions',
                            kind: 'prune_pending_completions',
                            ids: orphanedIds
                        }]
                    });
                } catch (error) {
                    reportAethermoorError(
                        error,
                        'Could not prune discarded quest completion',
                        `pending-prune:${orphanedIds.join(',')}`
                    );
                }
            }

            if (toFlush.length > 0) {
                const beforeFlush = clone(
                    activeChatMetadata?.[AETHERMOOR_METADATA_KEY]?.state || preFlushState
                );
                let flushedAny = false;

                for (const item of toFlush) {
                    try {
                        const flushCase = item.kind === 'quest_delivery'
                            ? {
                                name: 'flush_pending_quest_delivery',
                                kind: 'quest_delivery',
                                questId: item.questId,
                                fromPendingFlush: true,
                                deferNotifications: true
                            }
                            : {
                                name: 'flush_pending_quest_event',
                                kind: 'quest_event',
                                event: item.event || 'found',
                                questId: item.questId,
                                questItemId: item.questItemId,
                                fromPendingFlush: true,
                                deferNotifications: true
                            };

                        const output = await runGenerationMechanic({
                            cases: [flushCase]
                        });

                        assert(
                            output?.ok === true &&
                            output.results?.[0]?.ok !== false,
                            output?.results?.[0]?.error ||
                                'Pending quest completion failed'
                        );
                        flushedAny = true;
                    } catch (error) {
                        if (aethermoorOwnerIsCurrent(generationOwner)) {
                            reportAethermoorError(
                                error,
                                'Quest confirmation failed. Queued movement preserved.',
                                `pending-complete:${item.id}`
                            );
                        }
                        if (typeof _abort === 'function') _abort(true);
                        return;
                    }
                }

                if (flushedAny && activeChatMetadata?.[AETHERMOOR_METADATA_KEY]?.state) {
                    deferredCompletionNotice = {
                        before: beforeFlush,
                        after: clone(activeChatMetadata[AETHERMOOR_METADATA_KEY].state)
                    };
                }
            }
        }

        const encounterBlocksQueue = hasLiveEncounter(
            activeChatMetadata[AETHERMOOR_METADATA_KEY]?.state
        );

        const queuedInn = isSwipeOrRegen || encounterBlocksQueue
            ? null
            : aethermoorUi.takeQueuedInn(activeChatMetadata);

        if (queuedInn) {
            try {
                const output = await runGenerationMechanic({
                    cases: [{
                        name: 'commit_inn_services',
                        kind: 'inn',
                        action: 'commit',
                        basket: { choices: queuedInn.choices }
                    }]
                });

                assert(
                    output?.ok === true &&
                    output.results?.[0]?.ok !== false,
                    output?.results?.[0]?.error ||
                        'Inn services were rejected'
                );
            } catch (error) {
                reportAethermoorError(
                    error,
                    'Inn services failed',
                    `inn-commit:${Date.now()}:` +
                        `${error instanceof Error ? error.message : String(error)}`
                );
            }
        }

        const queuedMove = isSwipeOrRegen || encounterBlocksQueue
            ? null
            : aethermoorUi.takeQueuedMove(activeChatMetadata);

        const preEnterMovement =
            !isSwipeOrRegen &&
            queuedMove?.parsed.kind === 'instance' &&
            queuedMove.parsed.action === 'move' &&
            queuedMove.parsed.enterInstanceId
                ? {
                    index: lastUserIndex,
                    text: `${lastUserText}\n${queuedMove.parsed.enterCommand || instanceCommand(queuedMove.parsed.enterInstanceId, 'enter')}`,
                    instanceId: queuedMove.parsed.enterInstanceId,
                    action: 'enter',
                    roomId: null
                }
                : null;

        const localMovement = isSwipeOrRegen || encounterBlocksQueue
            ? null
            : queuedMove?.parsed.kind === 'instance'
                ? {
                    index: lastUserIndex,
                    text: `${lastUserText}\n${queuedMove.command}`,
                    instanceId: queuedMove.parsed.instanceId,
                    action: queuedMove.parsed.action,
                    roomId: queuedMove.parsed.roomId
                }
                : queuedMove?.parsed.exitInstanceId
                    ? {
                        index: lastUserIndex,
                        text: `${lastUserText}\n${queuedMove.parsed.exitCommand || instanceCommand(queuedMove.parsed.exitInstanceId, 'exit')}`,
                        instanceId: queuedMove.parsed.exitInstanceId,
                        action: 'exit',
                        roomId: null
                    }
                    : queuedMove
                        ? null
                        : findLatestUserInstanceMovement(chat);

        const canChainOverlandMove =
            !localMovement || localMovement.action === 'exit';

        const movement =
            isSwipeOrRegen || encounterBlocksQueue ||
            !canChainOverlandMove
                ? null
                : queuedMove?.parsed.kind === 'travel'
                    ? {
                        index: lastUserIndex,
                        text: `${lastUserText}\n${queuedMove.command}`,
                        destinationId: queuedMove.parsed.destinationId,
                        explicit: true
                    }
                    : queuedMove
                        ? null
                        : findLatestUserMovement(chat);

        {
            let canProceedToLocal = true;
            let canProceedToOverland = true;

            if (preEnterMovement) {
                movedThisTurn = true;
                try {
                    const output = await runGenerationMechanic({
                        cases: [{
                            name: 'resolve_instance_enter_command',
                            kind: 'instance',
                            stepId: travelStepId(preEnterMovement),
                            instanceId: preEnterMovement.instanceId,
                            action: 'enter'
                        }]
                    });

                    assert(
                        output?.ok === true,
                        output?.results?.[0]?.error ||
                            'Instance entry was rejected'
                    );
                } catch (error) {
                    canProceedToLocal = false;
                    canProceedToOverland = false;
                    reportAethermoorError(
                        error,
                        'Instance entry failed',
                        `instance-enter:${travelStepId(preEnterMovement)}:` +
                            `${error instanceof Error ? error.message : String(error)}`
                    );
                }
            }

            if (localMovement && canProceedToLocal) {
                movedThisTurn = true;
                try {
                    const output = await runGenerationMechanic({
                        cases: [{
                            name: 'resolve_instance_command',
                            kind: 'instance',
                            stepId: travelStepId(localMovement),
                            instanceId: localMovement.instanceId,
                            action: localMovement.action,
                            ...(localMovement.roomId
                                ? { roomId: localMovement.roomId }
                                : {})
                        }]
                    });

                    assert(
                        output?.ok === true,
                        output?.results?.[0]?.error ||
                            'Instance movement was rejected'
                    );
                } catch (error) {
                    canProceedToOverland = false;
                    reportAethermoorError(
                        error,
                        'Instance movement failed',
                        `instance-move:${travelStepId(localMovement)}:` +
                            `${error instanceof Error ? error.message : String(error)}`
                    );
                }
            }

            if (movement && canProceedToOverland) {
                movedThisTurn = true;
                try {
                    const output = await runGenerationMechanic({
                        cases: [{
                            name: 'resolve_movement_command',
                            kind: 'travel',
                            stepId: travelStepId(movement),
                            destinationId:
                                movement.destinationId || undefined
                        }]
                    });
                    assert(
                        output?.ok === true,
                        output?.results?.[0]?.error ||
                            'Travel was rejected'
                    );
                } catch (error) {
                    reportAethermoorError(
                        error,
                        'Travel failed',
                        `travel:${travelStepId(movement)}:` +
                            `${error instanceof Error ? error.message : String(error)}`
                    );
                }
            }
        }

        /*
         * Resolve one NPC-agnostic local opportunity check BEFORE the
         * GM writes this reply. Identity comes from the saved user
         * message, so regenerating the same reply cannot reroll it.
         *
         * Do not check while an unpublished opportunity already exists.
         * The roll is made only in a free settlement scene.
         */
        const turnPosition = turnPositionForChat(chat, lastUserIndex);
        if (!aethermoorOwnerIsCurrent(generationOwner)) return;
        const preCheckStored =
            activeChatMetadata[AETHERMOOR_METADATA_KEY];
        const isSwipeOfLastTurn =
            isSwipeOrRegen ||
            lastTurnSnapshotMatches(
                preCheckStored?.lastTurnHandoff,
                turnPosition,
                lastUserIndex,
                lastUserHash,
                isSwipeOrRegen
            );

        let msqOfferedThisTurn = false;
        let msqOfferedQuestId = null;
        const msqCheckState = preCheckStored?.state;
        const msqUserIndex = findLastUserMessage(chat);
        const msqUserText = chat[msqUserIndex]?.mes;
        const msqCheckId =
            msqUserIndex >= 0 && typeof msqUserText === 'string'
                ? `msq-${chat.slice(0, msqUserIndex).filter(item => item?.is_system !== true).length}-${worldHash(msqUserText).toString(36)}`
                : null;

        if (
            (!isSwipeOfLastTurn || movedThisTurn) &&
            msqCheckState?.world?.zones?.[msqCheckState.zone]?.spine?.established === true &&
            !msqCheckState.currentJourney &&
            !msqCheckState.activeInstanceId &&
            !['active', 'spotted'].includes(msqCheckState.encounter?.status)
        ) {

            try {
                const msqOut = await runGenerationMechanic({
                    cases: [{
                        name: 'check_zone_msq_progression',
                        kind: 'msq',
                        action: 'check',
                        deferNotifications: true,
                        ...(msqCheckId ? { checkId: msqCheckId } : {})
                    }]
                });

                const offeredMsq = msqOut?.results?.[0]?.result?.quest || null;
                if (offeredMsq) {
                    msqOfferedThisTurn = true;
                    msqOfferedQuestId = offeredMsq.id;
                }
            } catch (error) {
                reportAethermoorError(error, 'MSQ progression check failed');
            }
        }

        if (!aethermoorOwnerIsCurrent(generationOwner)) return;
        const currentMetadata = activeChatMetadata;
        const currentState =
            currentMetadata[AETHERMOOR_METADATA_KEY]?.state;
        const currentSettlement = currentState &&
            Object.values(
                currentState.world?.settlements || {}
            ).find(entry =>
                entry.locationId === currentState.currentLocationId &&
                entry.zone === currentState.zone
            );
        const currentSpineReady =
            currentState?.world?.zones?.[currentState.zone]?.spine?.established === true;
        const hasPendingStockNames = Boolean(
            currentState &&
            stockNamingEntries(currentState, currentState.zone).some(
                entry => typeof currentState.cosmeticStockNames?.[currentState.zone]?.[entry.key] !== 'string'
            )
        );

        if (
            !isSwipeOfLastTurn &&
            !movedThisTurn &&
            !msqOfferedThisTurn &&
            currentSettlement &&
            currentSpineReady &&
            !hasPendingStockNames &&
            !currentState.currentJourney &&
            !currentState.activeInstanceId &&
            !['active', 'spotted'].includes(
                currentState.encounter?.status
            )
        ) {

            const userIndex = findLastUserMessage(chat);
            const userText = chat[userIndex]?.mes;
            const pendingContact = Object.values(
                currentState.socialOpportunities?.contacts || {}
            ).some(contact =>
                contact.settlementId === currentSettlement.id &&
                (Boolean(contact.pendingQuest) || Boolean(contact.pendingRumor))
            );

            if (
                userIndex >= 0 &&
                typeof userText === 'string' &&
                !pendingContact
            ) {
                const savedPosition = chat
                    .slice(0, userIndex)
                    .filter(item => item?.is_system !== true)
                    .length;

                const socialId =
                    `work-${savedPosition}-` +
                    worldHash(userText).toString(36);

                try {
                    await runGenerationMechanic({
                        cases: [{
                            name: 'prepare_local_opportunity',
                            kind: 'social',
                            action: 'check_work',
                            socialId
                        }]
                    });
                } catch (error) {
                    reportAethermoorError(
                        error,
                        'Local opportunity check failed',
                        `local-work:${socialId}`
                    );
                }
            }
        }
        if (!aethermoorOwnerIsCurrent(generationOwner)) return;

        const pending = getPendingAethermoorHandoffs(
            turnPosition,
            lastUserIndex,
            lastUserHash,
            isSwipeOrRegen
        );

        const metadata = pending.metadata;
        const persistentEntries = clone(pending.entries);

        // Remove obsolete queued copies of private scene instructions.
        const entries = pending.entries.filter(
            entry =>
                entry.type !== 'quest_context' &&
                entry.type !== 'quest_delivery_context'
        );

        const state = metadata?.[AETHERMOOR_METADATA_KEY]?.state;
        const contextState = state ? clone(state) : null;

        const activeSwipeReplySlot =
            isSwipeOrRegen && Number.isInteger(turnPosition)
                ? turnPosition + 1
                : null;

        if (contextState && activeSwipeReplySlot !== null) {
            if (
                contextState.encounter?.status === 'spotted' &&
                contextState.encounter.turn === 0 &&
                contextState.encounter.narrativeReplySlot === activeSwipeReplySlot
            ) {
                const discardedId = contextState.encounter.id;
                contextState.encounter = null;
                for (let i = entries.length - 1; i >= 0; i--) {
                    if (
                        entries[i].subtype === 'encounter_spotted' &&
                        entries[i].encounterId === discardedId
                    ) {
                        entries.splice(i, 1);
                    }
                }
            }
            if (contextState.gmQuestProposals?.pending?.replySlot === activeSwipeReplySlot) {
                contextState.gmQuestProposals.pending = null;
            }

            const curZoneRec = contextState.world?.zones?.[contextState.zone];

            // A swipe of the original worldbuilding reply receives the
            // same creative opportunity, without seeing its prior draft.
            // Only the detached prompt context is modified here.
            if (
                curZoneRec?.regionalIdentity?.establishedAtSlot ===
                    activeSwipeReplySlot &&
                curZoneRec.regionalIdentity.establishedForUserHash ===
                    lastUserHash
            ) {
                delete curZoneRec.regionalIdentity;
            }

            if (Array.isArray(curZoneRec?.spineLogs)) {
                curZoneRec.spineLogs = curZoneRec.spineLogs.filter(
                    entry => entry?.replySlot !== activeSwipeReplySlot
                );
            }
            for (const settlement of Object.values(contextState.world?.settlements || {})) {
                if (!settlement?.cast) continue;
                for (const [key, entry] of Object.entries(settlement.cast)) {
                    if (entry?.createdAtSlot === activeSwipeReplySlot) {
                        delete settlement.cast[key];
                    }
                }
            }
            if (contextState.world?.subplots) {
                for (const [id, entry] of Object.entries(contextState.world.subplots)) {
                    if (entry?.createdAtSlot === activeSwipeReplySlot) {
                        delete contextState.world.subplots[id];
                    }
                }
            }
        }

        const questJournal = contextState
            ? ensureQuestJournal(contextState)
            : null;

        // Rebuild the accepted-contract reference from current saved
        // progress every reply, independently of location-specific
        // discovery briefings and cargo handover instructions.
        const openQuestPacket = questJournalContextPacket(
            questJournal?.accepted || [],
            contextState
        );

        if (openQuestPacket) {
            entries.push({
                id: 'quest-journal-context',
                type: 'quest_journal_context',
                packet: openQuestPacket
            });
        }

              /*
         * The journal, not activeQuest selection, determines which accepted
         * quests concern this location. Context is detached and read-only:
         * it never prepares or saves discoveries during prompt construction.
         */
        const relevantQuests = (questJournal?.accepted || [])
            .filter(quest =>
                quest?.status === 'in_progress' &&
                (
                    quest.destinationId === contextState.currentLocationId ||
                    quest.turnIn?.locationId === contextState.currentLocationId
                )
            );

        if (
            contextState &&
            !contextState.currentJourney &&
            !contextState.activeInstanceId &&
            !['active', 'spotted'].includes(
                contextState.encounter?.status
            )
        ) {
            for (const quest of relevantQuests) {

                if (
                    contextState.currentLocationId === quest.destinationId
                ) {
                    const step = quest.currentGate?.step || 1;
                    const briefKey = `${quest.id}:${step}`;
                    const briefedAt = contextState.questBriefedGates?.[briefKey];
                    const alreadyBriefed =
                        Number.isInteger(briefedAt) &&
                        turnPosition !== null &&
                        briefedAt < turnPosition;

                    const packet = alreadyBriefed
                        ? questDiscoveryReminderPacket(quest)
                        : questDiscoveryContextPacket(quest, contextState);

                    if (packet) {
                        entries.push({
                            id: alreadyBriefed
                                ? `scene-reminder-${quest.id}-${step}`
                                : `scene-context-${quest.id}-${step}`,
                            type: 'quest_context',
                            packet
                        });
                    }
                }

                if (
                    quest.structureV2?.family === 'retrieve_item' &&
                    quest.objectiveResolution &&
                    quest.deliveryReady === true &&
                    contextState.currentLocationId ===
                        quest.turnIn?.locationId
                ) {
                    const cargo = quest.discoveries?.find(
                        item => item.id === quest.turnIn?.discoveryId
                    );

                    if (!cargo || cargo.state !== 'acquired') continue;

                    entries.push({
                        id: `cargo-delivery-${quest.id}`,
                        type: 'quest_delivery_context',
                        packet: questCargoDeliveryPacket(quest, cargo)
                    });
                }
            }
        }


        /*
         * Ask for a site's cosmetic identity only when the crew reaches
         * its entrance or is exploring it. Resend an established identity
         * during exploration so the GM need not remember a consumed
         * handoff or infer the theme from generic room labels.
         */
        if (contextState && !contextState.currentJourney) {
            const instance = contextState.activeInstanceId
                ? contextState.instances?.[
                    contextState.activeInstanceId
                  ]
                : Object.values(
                    contextState.instances || {}
                  ).find(site =>
                    site.entranceId ===
                        contextState.currentLocationId
                  );

            const swipeReplySlot =
                isSwipeOrRegen && Number.isInteger(turnPosition)
                    ? turnPosition + 1
                    : null;

            if (
                instance &&
                contextState.zone === instance.zone &&
                contextState.currentLocationId === instance.entranceId
            ) {
                const themeEstablishedEarlier =
                    instance.presentation?.established === true &&
                    !(swipeReplySlot !== null && instance.presentation.establishedAtSlot === swipeReplySlot);

                if (themeEstablishedEarlier) {
                    entries.push({
                        id: `instance-identity-${instance.id}`,
                        type: 'instance_identity',
                        packet: instanceIdentityPacket(
                            instance,
                            contextState.world?.zones?.[instance.zone]?.spine || null
                        )
                    });
                } else {
                    entries.push({
                        id: `instance-theme-request-${instance.id}`,
                        type: 'instance_theme_request',
                        packet: instanceThemeRequestPacket(contextState, instance)
                    });
                }
            }
        }

        const isEnRoute =
            contextState?.world?.zones?.[contextState.zone]?.regionMap?.enRoute === true;

        /*
         * While en route on a fictional long-haul passage, keep civilian
         * commerce, supplies, subplots, and passenger seeds active while
         * suppressing encounters, quest proposals, and new-region setup
         * until the player steps onto the new overland map.
         */
        if (isEnRoute) {
            const passagePacket = enRouteContextPacket(contextState);
            if (passagePacket) {
                entries.push({
                    id: `en-route-context-${contextState.zone}`,
                    type: 'en_route_context',
                    packet: passagePacket
                });
            }
            entries.push({
                id: `civilian-expense-en-route-${contextState.zone}`,
                type: 'economy_reference',
                packet: civilianExpensePacket()
            });
        }

        /*
         * The narrator may create fictional complications, but only a
         * restricted request can turn one into an engine encounter.
         * Keep this unavailable during travel, en route transit, inside
         * instances, or while another encounter is unresolved.
         */
        if (
            contextState &&
            !isEnRoute &&
            !contextState.currentJourney &&
            !contextState.activeInstanceId &&
            !['active', 'spotted'].includes(
                contextState.encounter?.status
            )
        ) {
            entries.push({
                id: `gm-proposal-context-${contextState.zone}`,
                type: 'gm_proposal_context',
                packet: gmProposalContextPacket(contextState)
            });
        }
        if (contextState && !contextState.activeInstanceId) {
            const savedUserPosition = lastUserIndex >= 0
                ? chat.slice(0, lastUserIndex).filter(item => item?.is_system !== true).length
                : chat.filter(item => item?.is_system !== true).length;
            const profiles = freeZoneSettlement(contextState)
                ? statelessTurnNpcProfiles(contextState, savedUserPosition)
                : [];
            const immortalProfile = statelessTurnImmortalProfile(contextState, savedUserPosition);
            const nameRows = dealNameLedger(contextState, NAME_LEDGER_ROWS);

            entries.push({
                id: 'npc-introduction-context',
                type: 'npc_introduction_context',
                packet: npcIntroductionPacket(profiles, immortalProfile, nameRows)
            });
        }

        /*
         * Supply the interaction rule on ordinary settlement replies,
         * not only after a quest result has already been queued. Include
         * saved contact results so a resumed conversation does not depend
         * on a consumed one-use handoff or long-term LLM memory.
         */
        if (
            contextState &&
            !isEnRoute &&
            !contextState.currentJourney &&
            !contextState.activeInstanceId &&
            !['active', 'spotted'].includes(
                contextState.encounter?.status
            )
        ) {

            const settlement = Object.values(
                contextState.world?.settlements || {}
            ).find(entry =>
                entry.locationId === contextState.currentLocationId &&
                entry.zone === contextState.zone
            );
            if (settlement) {
                const workContextId = `settlement-work-context-${settlement.id}`;
                const hasRestoredWorkReveal = entries.some(
                    entry =>
                        entry.id === workContextId &&
                        Boolean(entry.pendingWorkReveal)
                );

                const socialContext = settlementSocialContextPacket(
                    contextState,
                    settlement
                );

                if (!hasRestoredWorkReveal && socialContext.workPacket) {
                    entries.push({
                        id: workContextId,
                        type: 'discovery',
                        packet: socialContext.workPacket,
                        ...(socialContext.pendingWorkReveal
                            ? { pendingWorkReveal: socialContext.pendingWorkReveal }
                            : {})
                    });
                }

                if (socialContext.castPacket) {
                    entries.push({
                        id: `settlement-cast-${settlement.id}`,
                        type: 'social_context',
                        packet: socialContext.castPacket
                    });
                }

                entries.push({
                    id: `civilian-expense-context-${settlement.id}`,
                    type: 'economy_reference',
                    packet: civilianExpensePacket()
                });

                const onwardRoadsPacket =
                    onwardRoadsContextPacket(contextState);

                if (onwardRoadsPacket) {
                    entries.push({
                        id: `onward-roads-context-${settlement.id}`,
                        type: 'onward_roads_context',
                        packet: onwardRoadsPacket
                    });
                }

                const swipeReplySlot =
                    isSwipeOrRegen && Number.isInteger(turnPosition)
                        ? turnPosition + 1
                        : null;
                const currentZoneSpine =
                    contextState.world?.zones?.[contextState.zone]?.spine;
                const currentSpineEstablished =
                    currentZoneSpine?.established === true &&
                    !(swipeReplySlot !== null && currentZoneSpine.establishedAtSlot === swipeReplySlot);

                const namingEntries =
                    stockNamingEntries(contextState, contextState.zone);

                const savedNames =
                    contextState.cosmeticStockNames?.[
                        contextState.zone
                    ] || {};

                const missingNamingEntries =
                    namingEntries.filter(entry =>
                        typeof savedNames[entry.key] !== 'string'
                    );

                const shopBriefedAt =
                    contextState.shopBriefedZones?.[contextState.zone];
                const shopAlreadyBriefed =
                    shopBriefedAt === true ||
                    (
                        Number.isInteger(shopBriefedAt) &&
                        turnPosition !== null &&
                        shopBriefedAt < turnPosition
                    );

                const curioBriefedAt = contextState.curioBriefedForVisit;
                const curioAlreadyBriefed =
                    curioBriefedAt === true ||
                    (
                        Number.isInteger(curioBriefedAt) &&
                        turnPosition !== null &&
                        curioBriefedAt < turnPosition
                    );

                if (missingNamingEntries.length > 0) {
                    entries.push({
                        id: `stock-naming-zone-${contextState.zone}`,
                        type: 'cosmetic_naming',
                        packet: stockNamingRequestPacket(
                            contextState,
                            contextState.zone,
                            missingNamingEntries
                        )
                    });
                } else if (
                    currentSpineEstablished &&
                    !shopAlreadyBriefed
                ) {
                    entries.push({
                        id: `shop-briefing-zone-${contextState.zone}`,
                        type: 'shop_briefing',
                        packet: settlementShopBriefingPacket(
                            contextState,
                            settlement,
                            {
                                herbalistDiscountPct:
                                    settlementRepDiscount(
                                        contextState,
                                        settlement
                                    ).herbalistPct
                            }
                        )
                    });
                } else if (
                    currentSpineEstablished &&
                    (contextState.inventory?.curios || []).length > 0 &&
                    !curioAlreadyBriefed
                ) {
                    entries.push({
                        id: 'curio-briefing-visit',
                        type: 'shop_briefing',
                        packet:
                            'PRIVATE CURIO BUYER RULE — do not recite.\n' +
                            'The Blacksmith, Herbalist, and Innkeeper do NOT buy curios; if offered one, they decline and wave it off.\n' +
                            'Only a pawnbroker, scrap-dealer, or niche collector will buy curios.\n' +
                            'Equipment and Aether Matrix reclamation is a separate Blacksmith service completed through the System interface.\n' +
                            'Record this rule in a 1-line <template> note so it stays active during this visit.'
                    });
                }
            }

            const swipeReplySlot =
                isSwipeOrRegen && Number.isInteger(turnPosition)
                    ? turnPosition + 1
                    : null;
            const currentZoneRecord =
                contextState.world?.zones?.[contextState.zone];
            const currentSpine = currentZoneRecord?.spine;
            const spineEstablishedEarlier =
                currentSpine?.established === true &&
                !(swipeReplySlot !== null && currentSpine.establishedAtSlot === swipeReplySlot);

            if (spineEstablishedEarlier) {
                entries.push({
                    id: `zone-spine-ambient-${contextState.zone}`,
                    type: 'zone_spine_context',
                    packet: zoneSpineAmbientPacket(contextState, currentZoneRecord)
                });

                // The natural walk from the arrival border to town replaces
                // the old three-segment preparation corridor. Generate stock
                // only after the regional spine is established. Never add
                // merchant road advice outside the settlement.
                if (
                    !settlement &&
                    currentZoneRecord?.regionMap?.entryNodeId &&
                    !entries.some(entry =>
                        entry.type === 'cosmetic_naming' ||
                        entry.type === 'instance_theme_request'
                    )
                ) {
                    const zone = contextState.zone;
                    const saved = contextState.cosmeticStockNames?.[zone] || {};
                    const missing = stockNamingEntries(contextState, zone)
                        .filter(entry => typeof saved[entry.key] !== 'string');

                    if (missing.length > 0) {
                        entries.push({
                            id: `stock-naming-zone-${zone}`,
                            type: 'cosmetic_naming',
                            packet: stockNamingRequestPacket(
                                contextState, zone, missing
                            )
                        });
                    }
                }

            } else if (
                !entries.some(
                    entry =>
                        entry.type === 'cosmetic_naming' ||
                        entry.type === 'instance_theme_request'
                )
            ) {
                entries.push({
                    id: `zone-spine-request-${contextState.zone}`,
                    type: 'zone_spine_request',
                    packet: zoneSpineRequestPacket(
                        contextState,
                        contextState.zone
                    )
                });
            }
        }

        /*
         * Enduring regional identity is reference, not an event.
         * Establish alongside the spine where possible. Older regions
         * acquire identity without rerolling their existing adventure.
         * Do not compete with stock or instance naming requests.
         */
        if (
            contextState &&
            !isEnRoute &&
            !contextState.currentJourney &&
            !contextState.activeInstanceId &&
            !hasLiveEncounter(contextState)
        ) {
            const zone = contextState.zone;
            const record = contextState.world?.zones?.[zone];
            const atSettlement = Boolean(
                freeZoneSettlement(contextState)
            );

            if (record?.visited === true) {
                const reference = regionalIdentityContextPacket(
                    contextState,
                    atSettlement
                );

                if (reference) {
                    entries.push({
                        id: `regional-identity-context-${zone}`,
                        type: 'regional_identity_context',
                        packet: reference
                    });
                }

                const preparingSpine = entries.some(entry =>
                    entry.type === 'zone_spine_request'
                );

                const otherNaming = entries.some(entry =>
                    entry.type === 'cosmetic_naming' ||
                    entry.type === 'instance_theme_request'
                );

                if (
                    !record.regionalIdentity &&
                    !otherNaming &&
                    (preparingSpine || record.spine?.established === true)
                ) {
                    entries.push({
                        id: `regional-identity-request-${zone}`,
                        type: 'regional_identity_request',
                        packet: regionalIdentityRequestPacket(
                            contextState,
                            zone
                        )
                    });
                }
            }
        }

        const activeSubplots = Object.values(
            contextState?.world?.subplots || {}
        ).filter(entry => entry?.status === 'active');

        if (activeSubplots.length > 0) {
            entries.push({
                id: `subplot-context-${activeSubplots
                    .map(entry => entry.id)
                    .sort()
                    .join('-')}`,
                type: 'subplot_context',
                packet: subplotContextPacket(activeSubplots)
            });
        }

        /*
         * Staggered 3-segment pre-warming on zone_transition journeys:
         * Segment 1 requests ZONE_SPINE; Segment 2 requests STOCK_NAMES;
         * Segment 3 arrival has both ready with zero JSON tax.
         */
        const prewarmZone = contextState &&
            !['active', 'spotted'].includes(contextState.encounter?.status)
            ? prewarmTargetZone(contextState)
            : null;

        if (prewarmZone) {
            const swipeReplySlot =
                isSwipeOrRegen && Number.isInteger(turnPosition)
                    ? turnPosition + 1
                    : null;
            const nextZoneRecord = contextState.world?.zones?.[prewarmZone];
            const nextSpineEstablishedEarlier =
                nextZoneRecord?.spine?.established === true &&
                !(swipeReplySlot !== null && nextZoneRecord.spine.establishedAtSlot === swipeReplySlot);
            if (!nextSpineEstablishedEarlier) {
                entries.push({
                    id: `zone-spine-request-${prewarmZone}`,
                    type: 'zone_spine_request',
                    packet: zoneSpineRequestPacket(contextState, prewarmZone)
                });
            } else {

                const nextNamingEntries =
                    stockNamingEntries(contextState, prewarmZone);
                const nextSavedNames =
                    contextState.cosmeticStockNames?.[prewarmZone] || {};
                const nextMissing = nextNamingEntries.filter(
                    entry => typeof nextSavedNames[entry.key] !== 'string'
                );

                if (nextMissing.length > 0) {
                    entries.push({
                        id: `stock-naming-zone-${prewarmZone}`,
                        type: 'cosmetic_naming',
                        packet: stockNamingRequestPacket(
                            contextState,
                            prewarmZone,
                            nextMissing
                        )
                    });
                }
            }
        }

        if (!metadata || (entries.length === 0 && !contextState?.crew)) {
            console.log('[Aethermoor] No handoff queued');
            return;
        }

        // The handoff is inserted for generation. Retain its exact object
        // and metadata reference so cleanup cannot affect another chat.
        const { message, keptEntries } = makeAethermoorHandoffMessage(
            entries,
            contextState
        );

        recordNarrationDebug('handoff_injected', {
            handoffIds: keptEntries.map(entry => entry.id),
            text: message.mes
        });
        chat.splice(
            lastUserIndex >= 0
                ? lastUserIndex + 1
                : chat.length,
            0,
            message
        );

        const persistentForTurn = [
            ...persistentEntries,
            ...keptEntries.filter(
                entry =>
                    Boolean(entry.pendingWorkReveal) &&
                    !persistentEntries.some(saved => saved.id === entry.id)
            )
        ];

        aethermoorInjectedHandoff = {
            chat,
            message,
            metadata,
            owner: generationOwner,
            turnPosition,
            userIndex: lastUserIndex,
            userHash: lastUserHash,
            isSwipeOrRegen,
            persistentEntries: persistentForTurn,
            ids: keptEntries.map(entry => entry.id),
            pendingWorkReveals: keptEntries
                .map(entry => entry.pendingWorkReveal)
                .filter(Boolean),
            deferredOfferQuestIds: [
                ...keptEntries.flatMap(entry =>
                    Array.isArray(entry.offerQuestIds) ? entry.offerQuestIds : []
                ),
                ...(msqOfferedQuestId ? [msqOfferedQuestId] : [])
            ],
            deferredCompletionNotice
        };

        console.log(
            '[Aethermoor] Injected ordered mechanics handoff',
            {
                count: keptEntries.length,
                ids: keptEntries.map(entry => entry.id)
            }
        );
    };

async function consumeAethermoorHandoff(injected) {
    if (!injected || injected.consumed) return;

    if (injected.consumePromise) {
        await injected.consumePromise;
        return;
    }

    injected.consumePromise = queueAethermoor(async () => {
        if (injected.consumed) return;

        if (!aethermoorOwnerIsCurrent(injected.owner)) return;

        const context = getContext();
        const previous =
            injected.metadata[AETHERMOOR_METADATA_KEY];

        if (!previous?.state) return;

        // Consumption changes queue entries, briefing markers and
        // potentially published social opportunities. Prepare all of
        // them on a detached wrapper so a failed save loses nothing.
        const stored = clone(previous);
        const consumedIds = new Set(injected.ids);
        const queue = migrateAethermoorHandoffs(stored);

        if (
            Number.isInteger(injected.userIndex) &&
            injected.userIndex >= 0 &&
            Array.isArray(injected.persistentEntries) &&
            injected.persistentEntries.length > 0
        ) {
            const existingSnap =
                lastTurnSnapshotMatches(
                    stored.lastTurnHandoff,
                    injected.turnPosition,
                    injected.userIndex,
                    injected.userHash,
                    injected.isSwipeOrRegen === true
                )
                    ? stored.lastTurnHandoff.entries || []
                    : [];
            const seenSnap = new Set(existingSnap.map(entry => entry.id));
            stored.lastTurnHandoff = {
                turnPosition: injected.turnPosition,
                userIndex: injected.userIndex,
                userHash: injected.userHash ?? null,
                entries: [
                    ...existingSnap,
                    ...clone(injected.persistentEntries).filter(
                        entry => !seenSnap.has(entry.id)
                    )
                ]
            };
        } else if (
            Number.isInteger(injected.userIndex) &&
            stored.lastTurnHandoff &&
            !lastTurnSnapshotMatches(
                stored.lastTurnHandoff,
                injected.turnPosition,
                injected.userIndex,
                injected.userHash,
                injected.isSwipeOrRegen === true
            )
        ) {
            delete stored.lastTurnHandoff;
        }

        stored.handoffQueue = queue.filter(
            entry => !consumedIds.has(entry.id)
        );

        /*
         * Authorize this specific roleplay slot for background processing.
         * Swipes share the authorization, but the selected reply supplies
         * the actual events when the player advances the conversation.
         * The original name deal and manual supply override survive swipes.
         */
        if (
            Number.isInteger(injected.turnPosition) &&
            Number.isInteger(injected.userHash)
        ) {
            const replySlot = injected.turnPosition + 1;
            const prior = stored.state.pendingBackgroundReply;
            const sameReply =
                prior?.replySlot === replySlot &&
                prior.userHash === injected.userHash &&
                prior.worldSeed === injected.owner.worldSeed;

            stored.state.pendingBackgroundReply = {
                replySlot,
                userHash: injected.userHash,
                worldSeed: injected.owner.worldSeed,
                zone: stored.state.zone,
                locationId: stored.state.currentLocationId,
                manualSupplyIds: sameReply && Array.isArray(prior.manualSupplyIds)
                    ? clone(prior.manualSupplyIds)
                    : [],
                nameRows: sameReply
                    ? clone(prior.nameRows || [])
                    : injected.ids.includes('npc-introduction-context')
                        ? dealNameLedger(stored.state, NAME_LEDGER_ROWS)
                        : []
            };
        }

        const briefMark = Number.isInteger(injected.turnPosition)
            ? injected.turnPosition
            : true;

        for (const id of consumedIds) {
            const match = /^shop-briefing-zone-([1-9]\d*)$/.exec(id);
            if (match && stored.state) {
                stored.state.shopBriefedZones ||= {};
                stored.state.shopBriefedZones[Number(match[1])] = briefMark;
                stored.state.curioBriefedForVisit = briefMark;
            }
            if (id === 'curio-briefing-visit' && stored.state) {
                stored.state.curioBriefedForVisit = briefMark;
            }
            const questCtxMatch = /^scene-context-(.+)-(\d+)$/.exec(id);
            if (questCtxMatch && stored.state && Number.isInteger(injected.turnPosition)) {
                stored.state.questBriefedGates ||= {};
                stored.state.questBriefedGates[
                    `${questCtxMatch[1]}:${questCtxMatch[2]}`
                ] = injected.turnPosition;
            }
        }

        let publishedWorkBefore = null;

        for (const reveal of injected.pendingWorkReveals || []) {
            if (!stored.state) continue;

            const contact =
                stored.state.socialOpportunities?.contacts?.[
                    `${reveal.settlementId}:${reveal.socialId}`
                ];

            const hasPendingOffer =
                contact?.result === 'offer' &&
                contact.pendingQuest &&
                contact.questId === contact.pendingQuest.id;
            const hasPendingRumor =
                contact?.result === 'rumor' &&
                Boolean(contact.pendingRumor);

            if (hasPendingOffer || hasPendingRumor) {
                if (hasPendingOffer) {
                    publishedWorkBefore ||= clone(stored.state);
                }
                const published = resolveSocialWorkReveal({
                    state: stored.state,
                    socialId: reveal.socialId
                });
                stored.state = published.state;
                stored.revision = (stored.revision || 0) + 1;
            }
        }

        if (!aethermoorOwnerIsCurrent(injected.owner)) return;

        injected.metadata[AETHERMOOR_METADATA_KEY] = stored;

        try {
            await context.saveMetadata();
        } catch (error) {
            if (injected.metadata[AETHERMOOR_METADATA_KEY] === stored) {
                injected.metadata[AETHERMOOR_METADATA_KEY] = previous;
            }
            throw error;
        }

        // A successful save is authoritative even if a subsequent
        // notification fails or the player changes chats.
        injected.consumed = true;
        if (!aethermoorOwnerIsCurrent(injected.owner)) return;

        if (publishedWorkBefore && stored.state) {
            aethermoorUi.scheduleAethermoorContractNotifications(
                publishedWorkBefore,
                stored.state,
                injected.metadata
            );
        }
        if (injected.deferredCompletionNotice) {
            aethermoorUi.scheduleAethermoorContractNotifications(
                injected.deferredCompletionNotice.before,
                injected.deferredCompletionNotice.after,
                injected.metadata
            );
        }

        if (
            Array.isArray(injected.deferredOfferQuestIds) &&
            injected.deferredOfferQuestIds.length > 0
        ) {
            aethermoorUi.scheduleOfferedQuestPopups(
                injected.deferredOfferQuestIds,
                injected.metadata
            );
        }

        recordNarrationDebug('handoff_consumed', {
            handoffIds: injected.ids
        });

        console.log(
            '[Aethermoor] Consumed ordered mechanics handoff',
            { ids: injected.ids }
        );

        if (
            injected.generationEnded &&
            aethermoorInjectedHandoff === injected
        ) {
            aethermoorInjectedHandoff = null;
        }
    });

    try {
        await injected.consumePromise;
    } catch (error) {
        injected.consumePromise = null;
        console.error(
            '[Aethermoor] Could not consume mechanics handoff',
            error
        );
    }
}

function registerAethermoorGenerationCleanup() {
    const { eventSource, event_types } = getContext();

    if (!eventSource || !event_types) {
        console.warn(
            'Aethermoor: SillyTavern event API unavailable; ' +
            'handoff cleanup disabled'
        );
        return;
    }

    const successEvents = [
        event_types.MESSAGE_RECEIVED,
        event_types.CHARACTER_MESSAGE_RENDERED
    ].filter(Boolean);

    const endedEvent = event_types.GENERATION_ENDED;

    if (successEvents.length === 0 || !endedEvent) {
        console.warn(
            'Aethermoor: Required generation events unavailable; ' +
            'handoff cleanup disabled'
        );
        return;
    }

    async function tryConsumeInjectedHandoff() {
        const injected = aethermoorInjectedHandoff;

        if (!injected) {
            return;
        }

        if (!injected.generationEnded) {
            console.log(
                '[Aethermoor] Reply event received; waiting for ' +
                'GENERATION_ENDED before consuming'
            );
            return;
        }

        if (injected.consumed) {
            return;
        }

        console.log(
            '[Aethermoor] Consuming completed mechanics handoff',
            { ids: injected.ids }
        );

        try {
            await injected.eventProcessing;
        } catch (error) {
            if (aethermoorOwnerIsCurrent(injected.owner)) {
                reportAethermoorError(error, 'Assistant reply processing failed');
            }
            return;
        }
        if (aethermoorInjectedHandoff !== injected ||
            !aethermoorOwnerIsCurrent(injected.owner)) return;
        await consumeAethermoorHandoff(injected);

        if (
            injected.consumed &&
            aethermoorInjectedHandoff === injected
        ) {
            aethermoorInjectedHandoff = null;
        }
    }

    for (const eventType of new Set(successEvents)) {
        eventSource.on(eventType, data => {
            const observed = getAssistantMessageText(data);

            recordNarrationDebug('assistant_notification', {
                eventType,
                messageId: observed?.messageId ?? null,
                text: observed?.text ?? null,
                textOrigin:
                    typeof data === 'string' ||
                    typeof data?.mes === 'string' ||
                    typeof data?.message === 'string' ||
                    typeof data?.message?.mes === 'string'
                        ? 'event_payload'
                        : 'chat_lookup',
                handoffIds: aethermoorInjectedHandoff?.ids || []
            });

            const injected = aethermoorInjectedHandoff;
            if (
                !injected ||
                injected.consumed ||
                !aethermoorOwnerIsCurrent(injected.owner) ||
                aethermoorRoleplayHandoffsPaused ||
                aethermoorTechnicalMessage(getContext().chat)
            ) return;

            // Rendering an older assistant message is not evidence
            // that our current generation produced a reply.
            const observedMeta = observed
                ? assistantReplyMetaForMessage(observed)
                : null;

            if (
                !observedMeta ||
                (Number.isInteger(injected.turnPosition) &&
                    observedMeta.replySlot !== injected.turnPosition + 1)
            ) return;

            // Historical renders must never execute gameplay tags.
            // Finish processing before publishing deferred offers.
            injected.eventProcessing ||= processAethermoorAssistantEvents(data);
            injected.replyReceived = true;
            console.log(
                '[Aethermoor] Assistant reply event received',

                {
                    eventType,
                    generationEnded: injected.generationEnded
                }
            );

            void tryConsumeInjectedHandoff();
        });
    }

    eventSource.on(endedEvent, () => {
        const injected = aethermoorInjectedHandoff;

        recordNarrationDebug('generation_ended', {
            handoffIds: injected?.ids || [],
            replyReceived: Boolean(injected?.replyReceived),
            temporaryHandoffPresent: Boolean(
                injected?.chat?.includes(injected.message)
            )
        });

        if (!injected) {
            return;
        }

        removeAethermoorHandoffFromChat(
            injected.chat,
            injected.message
        );

        injected.generationEnded = true;

        console.log(
            '[Aethermoor] Generation ended',
            {
                replyReceived: Boolean(injected.replyReceived)
            }
        );

        if (!injected.replyReceived) {
            /*
             * Do not consume yet. Some SillyTavern versions emit
             * MESSAGE_RECEIVED after GENERATION_ENDED.
             */
            console.warn(
                '[Aethermoor] No reply event yet; waiting briefly for ' +
                'late MESSAGE_RECEIVED or CHARACTER_MESSAGE_RENDERED'
            );

            setTimeout(() => {
                const current = aethermoorInjectedHandoff;

                if (
                    current === injected &&
                    !current.replyReceived &&
                    !current.consumed
                ) {
                    console.warn(
                        '[Aethermoor] No assistant reply event arrived; ' +
                        'handoff preserved'
                    );

                    aethermoorInjectedHandoff = null;
                }
            }, 1000);

            return;
        }

        void tryConsumeInjectedHandoff();
    });
}

const aethermoorUi = createAethermoorUi({
    AETHERMOOR_METADATA_KEY,
    AETHERMOOR_DEBUG_KEY,
    AETHERMOOR_DEBUG_LIMIT,
    INN_SERVICES,
    runStoredMechanic,
    resetAethermoorCampaign,
    reportAethermoorError,
    saveNarrationDebugChange,
    ensureQuestJournal,
    freeZoneSettlement,
    settlementRepDiscount,
    resolveVendorAction,
    resolveShadowDeckAction,
    normalizeEncounterPotionUses,
    passiveAttackPenalty,
    telegraphLabel,
    telegraphEffects,
    packTacticDefinition,
    isInstanceRoomBlocked,
    findInstancePath,
    findRegionPath,
    canSyncLocation,
    regionNodeDisplayLabel,
    routeNodeId,
    shortestRoute,
    destinationCommand,
    exploreRegionCommand,
    instanceCommand,
    AETHERMOOR_MOVE_COMMAND,
    AETHERMOOR_EXPLORE_COMMAND,
    AETHERMOOR_INSTANCE_COMMAND,
    isHandoffsPaused: () => aethermoorRoleplayHandoffsPaused,
    setHandoffsPaused: setAethermoorHandoffsPaused
});

jQuery(function () {
    try {
        registerAethermoorGenerationCleanup();
    } catch (error) {
        console.error(
            'Aethermoor: Generation cleanup registration failed',
            error
        );
    }

    try {
        aethermoorUi.createAethermoorController();
        aethermoorUi.registerAethermoorCombatAutoRefresh();
        aethermoorUi.registerAethermoorCampaignAutoRefresh();
    } catch (error) {
        console.error(
            'Aethermoor: Main controller initialization failed',
            error
        );
    }
});

// This is the end of index.js
