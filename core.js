// This is the start of core.js

/*
 * Core pure math, RNG, stat formulas, loot generation, and shared helpers.
 * Depends only on ./data.js — never imports from narration, UI, or index.js.
 */

import {
    ZONE_NAMES,
    REGION_PROGRESSION,
    AETHERMOOR_ACHIEVEMENTS,
    ACHIEVEMENT_PRIVILEGES,
    SYSTEM_PRIVILEGE_RULES,
    ORDINARY_GEAR_PROFILES,
    GEAR_QUALITY_MULTIPLIERS,
    AETHER_MATRIX_CATALOG,
    EQUIPMENT_IDENTITY_VERSION,
    BLACKSMITH_RULES,
    TREASURE_TABLES,
    EQUIPMENT_FINISHES,
    SKILL_TOME_CATALOG,
    SKILL_TOME_PROFICIENCIES,
    OFF_CLASS_LOOT,
    KEYSTONE_TRINKETS,
    CHRONICLE_CONFIG
} from './data.js';

export function worldHash(text) {
    let hash = 2166136261;

    for (let index = 0; index < text.length; index++) {
        hash ^= text.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
    }

    return hash >>> 0;
}
export function worldChoice(world, key, values) {
    assert(values.length > 0, 'World choice needs options');

    return values[
        worldHash(`${world.seed}:${key}`) % values.length
    ];
}

/*
 * Procedural selection only. Mix the upper and lower bits before
 * selecting from small ranges, especially binary choices.
 * Persistent IDs and historical worldHash callers retain their
 * original behavior. This never advances campaign RNG.
 */
export function worldSelectionHash(text) {
    let value = worldHash(text);
    value ^= value >>> 16;
    value = Math.imul(value, 0x7feb352d);
    value ^= value >>> 15;
    value = Math.imul(value, 0x846ca68b);
    value ^= value >>> 16;
    return value >>> 0;
}

export function createWorldSeed() {
    const values = new Uint32Array(1);

    if (globalThis.crypto?.getRandomValues) {
        globalThis.crypto.getRandomValues(values);
        return values[0] || 1;
    }

    return worldHash(`${Date.now()}:${Math.random()}`) || 1;
}

export function zoneDisplayName(state, zone = state?.zone) {
    const record = state?.world?.zones?.[zone];
    if (record?.name && !/^Zone\s+\d+$/i.test(record.name)) {
        return record.name;
    }
    if (ZONE_NAMES[zone]) return ZONE_NAMES[zone];
    if (record?.geography?.description) {
        return `Uncharted ${record.geography.description}`;
    }
    return 'Uncharted Region';
}

export function zoneNumber(key) {
    if (typeof key !== 'string') return null;

    const zone = Number(key);
    return Number.isSafeInteger(zone) &&
        zone >= 1 &&
        String(zone) === key
            ? zone
            : null;
}

/*
 * Public difficulty definitions remain available through core.js
 * so existing UI and engine imports continue to work.
 *
 * Difficulty changes enemy progression only. It does not increase
 * the power of equipment, crafting materials or civilian goods.
 */
export const ZONE_DIFFICULTIES =
    REGION_PROGRESSION.difficulties;

/*
 * Calculate a new region's permanent progression references.
 *
 * This function is pure:
 * - No campaign RNG.
 * - No world mutation.
 * - No dependency on the crew's future level.
 *
 * The engine installs this snapshot only on actual first arrival.
 * Forecasts may also use it without committing a destination.
 */
export function regionalProgressionSnapshot(
    zone,
    entryLevel,
    difficulty = REGION_PROGRESSION.defaultDifficulty
) {
    int(zone, 'regional progression zone', 1);
    int(entryLevel, 'regional entry level', 1);

    const definition = ZONE_DIFFICULTIES[difficulty];

    assert(
        definition &&
        definition.id === difficulty &&
        Number.isInteger(definition.offset),
        `Unknown regional difficulty: ${difficulty}`
    );

    const introductory =
        zone === REGION_PROGRESSION.introductoryZone;

    const startingLevel = introductory
        ? REGION_PROGRESSION.introductoryLevel
        : entryLevel;

    const baseLevel = introductory
        ? startingLevel
        : Math.max(1, startingLevel + definition.offset);

    const equipmentLevel = introductory
        ? startingLevel
        : Math.max(
            1,
            startingLevel + REGION_PROGRESSION.equipmentOffset
        );

    const economicLevel = introductory
        ? startingLevel
        : Math.max(
            1,
            startingLevel + REGION_PROGRESSION.economicOffset
        );

    return {
        progressionVersion: REGION_PROGRESSION.version,
        entryLevel: startingLevel,
        baseLevel,
        equipmentLevel,
        economicLevel,
        difficulty: introductory
            ? REGION_PROGRESSION.defaultDifficulty
            : definition.id,
        levelRange: [baseLevel, baseLevel + 4]
    };
}

/*
 * Enemy reference only.
 *
 * Ordinary enemy brackets, Elite brackets, regional Boss levels,
 * reinforcements and combat tiers use this reference.
 *
 * Existing Elite and Boss minimum-level rules remain independent.
 */
export function zoneBaseLevel(state, zone = state?.zone) {
    const saved = state?.world?.zones?.[zone]?.baseLevel;

    assert(
        Number.isInteger(saved) && saved >= 1,
        `Zone ${zone} has no established combat base level`
    );

    return saved;
}

/*
 * Equipment reference only.
 *
 * Blacksmith stock and newly generated equipment or materials
 * use the originating region's saved equipment reference.
 */
export function zoneEquipmentLevel(state, zone = state?.zone) {
    const saved = state?.world?.zones?.[zone]?.equipmentLevel;

    assert(
        Number.isInteger(saved) && saved >= 1,
        `Zone ${zone} has no established equipment reference`
    );

    return saved;
}

/*
 * Economic reference only.
 *
 * Regional contract payments, curio values and treasure silver
 * use this reference. Ordinary civilian prices remain independent
 * of regional progression. Combat silver follows enemy levels.
 */
export function zoneEconomicLevel(state, zone = state?.zone) {
    const saved = state?.world?.zones?.[zone]?.economicLevel;

    assert(
        Number.isInteger(saved) && saved >= 1,
        `Zone ${zone} has no established economic reference`
    );

    return saved;
}

/*
 * Preserve the existing treasure-value tier formula while
 * decoupling it from enemy difficulty.
 */
export function zoneEconomicTier(state, zone = state?.zone) {
    const level = zoneEconomicLevel(state, zone);

    return Math.max(1, Math.round((level + 4) / 5));
}

/*
 * Shared silver reference for ordinary contracts and MSQ chapters.
 * Contract-specific multipliers remain owned by the quest engine.
 */
export function zoneContractSilverUnit(state, zone = state?.zone) {
    return 2 * zoneEconomicLevel(state, zone) + 4;
}

function requireRegionalBase(baseLevel) {
    assert(
        Number.isInteger(baseLevel) && baseLevel >= 1,
        'A saved regional combat base level is required'
    );
    return baseLevel;
}

export function zoneMobLevels(zone, baseLevel) {
    const b = requireRegionalBase(baseLevel);
    return [b + 1, b + 2, b + 3];
}

export function zoneEliteLevels(zone, baseLevel) {
    const b = requireRegionalBase(baseLevel);
    return {
        mid: Math.max(4, b + 2),
        high: b + 4
    };
}

export function zoneBossLevel(zone, baseLevel) {
    return requireRegionalBase(baseLevel) + 4;
}

export function zoneTierFromBaseLevel(baseLevel) {
    const b = Number.isInteger(baseLevel) && baseLevel >= 1 ? baseLevel : 1;
    return 1 + Math.floor((b + 3) / 10);
}

export const ZONES = new Proxy({}, {
    get(_target, key) {
        const zone = zoneNumber(key);
        if (zone === null) return undefined;

        return {
            name: ZONE_NAMES[zone] || `Zone ${zone}`,
            base: Math.floor((5 * zone - 1) / 2),
            tier: Math.ceil(zone / 2),
            levels: [
                5 * zone - 3,
                5 * zone - 2,
                5 * zone - 1
            ]
        };
    }
});

export const TANSY_SLOTS = [
    'weapon', 'gloves', 'chest', 'trousers',
    'headgear', 'boots', 'neck', 'ring1', 'ring2'
];
export const QTIK_SLOTS = ['ring1', 'ring2', 'amulet', 'wristCuffs'];
export const MODULAR_TANSY = new Set([
    'headgear', 'boots', 'neck', 'ring1', 'ring2'
]);

export function assert(condition, message) {
    if (!condition) throw new Error(message);
}

export function int(value, label, minimum = 0) {
    assert(Number.isInteger(value) && value >= minimum,
        `${label} must be an integer >= ${minimum}`);
    return value;
}

export function clone(value) {
    return structuredClone(value);
}

export function enemyTier(level) {
    return 1 + Math.floor(level / 10);
}

export function nextXp(level) {
    int(level, 'level', 1);

    if (level < 10) {
        return 250 * level;
    }

    const targetPunchUpPacks =
        10 + 0.3 * (level - 10);

    const mixedPackXpAtTenLevelsAbove =
        16 * (level + 10);

    return Math.round(
        targetPunchUpPacks *
        mixedPackXpAtTenLevelsAbove
    );
}

export function mobStats(level, role) {
    int(level, 'mob level', 1);
    const specialist = ['archer', 'mender', 'hexer', 'buffer'].includes(role);

    if (specialist || role === 'trash') {
        return {
            maxHp: 10 + 5 * level,
            atk: 4 + 3 * level,
            def: Math.floor(level / 2),
            xpBase: 2 * level
        };
    }
    if (role === 'brute') {
        return {
            maxHp: 15 + 8 * level,
            atk: 6 + 4 * level,
            def: 2 + level,
            xpBase: 4 * level
        };
    }
    if (role === 'elite') {
        return {
            maxHp: 30 + 15 * level,
            atk: 10 + 5 * level,
            def: 2 + Math.floor(1.5 * level),
            xpBase: 20 * level
        };
    }
    if (role === 'boss') {
        return {
            maxHp: 60 + 30 * level,
            atk: 15 + 7 * level,
            def: 6 + 2 * level,
            xpBase: 50 * level
        };
    }
    throw new Error(`Unknown mob role: ${role}`);
}

function emptyGearBonus() {
    return {
        atk: 0,
        def: 0,
        hp: 0,
        luk: 0
    };
}

function roundGearBonus(value) {
    if (!Number.isFinite(value) || value <= 0) return 0;
    return Math.max(1, Math.round(value));
}

export function gearProfile(owner, slot) {
    const profile = ORDINARY_GEAR_PROFILES[owner]?.[slot];

    assert(
        profile,
        `No ordinary gear profile for ${owner}.${slot}`
    );

    return profile;
}

/*
 * ================================================================
 * PERMANENT EQUIPMENT IDENTITY
 * ================================================================
 *
 * A wearable item is an individual physical possession. Its
 * equipmentId survives equipping, displacement and future refits.
 *
 * Identity is independent of rarity, raw stat, allocation, cosmetic
 * name and current slot. In particular, changing ring fingers does
 * not create a different ring.
 *
 * IDs use a campaign-local sequence rather than RNG. Creating or
 * migrating equipment must never affect combat or treasure rolls.
 *
 * Historical receipts, pending quest rewards and encounter reward
 * plans are not owned equipment and do not receive individual IDs.
 */

export function isCrewEquipment(item) {
    if (
        !item ||
        typeof item !== 'object' ||
        Array.isArray(item) ||
        item.classRestricted === true
    ) {
        return false;
    }

    const slots = item.owner === 'tansy'
        ? TANSY_SLOTS
        : item.owner === 'qtik'
            ? QTIK_SLOTS
            : null;

    if (!slots || !slots.includes(item.slot)) {
        return false;
    }

    const stat = item.stat ?? item.rawStat;

    return Number.isInteger(stat) && stat > 0;
}

/*
 * Capture original commissioning identity once.
 *
 * Store both stable world-record IDs and historical display names.
 * This keeps favorite equipment descriptive even if old regional
 * world records are eventually compacted for long campaigns.
 *
 * Only genuine Blacksmith commissions should call this helper.
 * Do not manufacture provenance for found or historical items.
 */
export function equipmentCommissionProvenance(state, settlement) {
    assert(
        state?.world?.zones &&
        settlement &&
        typeof settlement === 'object',
        'Equipment provenance requires a saved settlement'
    );

    const zone = int(
        settlement.zone,
        'Commissioning region',
        1
    );

    const region = state.world.zones[zone];

    assert(
        region?.visited === true &&
        state.world.settlements?.[settlement.id]?.zone === zone &&
        zone === state.zone &&
        settlement.locationId === state.currentLocationId,
        'Commissioning settlement does not match the current region'
    );

    const savedSettlement =
        state.world.settlements[settlement.id];

    assert(
        savedSettlement.locationId === settlement.locationId,
        'Commissioning settlement location is invalid'
    );

    return {
        zone,
        regionName: zoneDisplayName(state, zone),
        settlementId: savedSettlement.id,
        settlementName: savedSettlement.label
    };
}

/*
 * The equipment sequence lives in inventory but is never reduced
 * when an item is sold or otherwise removed from ownership.
 */
function allocateEquipmentId(inventory) {
    const sequence = inventory.nextEquipmentId ?? 1;

    assert(
        Number.isSafeInteger(sequence) &&
        sequence >= 1 &&
        sequence < Number.MAX_SAFE_INTEGER,
        'Equipment identity sequence is invalid or exhausted'
    );

    inventory.nextEquipmentId = sequence + 1;

    return `equipment-${sequence}`;
}

function validateEquipmentProvenance(provenance) {
    if (provenance === null) {
        return;
    }

    assert(
        provenance &&
        typeof provenance === 'object' &&
        !Array.isArray(provenance) &&
        Number.isSafeInteger(provenance.zone) &&
        provenance.zone >= 1 &&
        typeof provenance.regionName === 'string' &&
        provenance.regionName.trim().length > 0 &&
        typeof provenance.settlementId === 'string' &&
        provenance.settlementId.trim().length > 0 &&
        typeof provenance.settlementName === 'string' &&
        provenance.settlementName.trim().length > 0,
        'Invalid equipment commissioning provenance'
    );
}

function validateEquipmentIdentity(item) {
    assert(
        item.equipmentIdentityVersion === EQUIPMENT_IDENTITY_VERSION,
        'Unsupported equipment identity version'
    );

    assert(
        typeof item.equipmentId === 'string' &&
        /^equipment-[1-9]\d*$/.test(item.equipmentId),
        'Invalid permanent equipment ID'
    );

    const sequence = Number(
        item.equipmentId.slice('equipment-'.length)
    );

    assert(
        Number.isSafeInteger(sequence) &&
        sequence >= 1 &&
        sequence < Number.MAX_SAFE_INTEGER,
        'Invalid equipment identity sequence'
    );

    validateEquipmentProvenance(item.provenance);

    assert(
        Number.isSafeInteger(item.refitCount) &&
        item.refitCount >= 0,
        'Invalid equipment refit count'
    );

    assert(
        Array.isArray(item.refitZones) &&
        item.refitZones.every(zone =>
            Number.isSafeInteger(zone) && zone >= 1
        ) &&
        new Set(item.refitZones).size === item.refitZones.length &&
        item.refitZones.length <= item.refitCount,
        'Invalid equipment refit region history'
    );

    return sequence;
}

/*
 * Apply identity to a genuinely new, owned item.
 *
 * The future commission transaction supplies real provenance.
 * Transitional drops and historical items receive null provenance.
 * A refit must preserve an existing identity, not call this helper.
 */
export function establishEquipmentIdentity(
    inventory,
    item,
    provenance = null
) {
    assert(
        inventory &&
        typeof inventory === 'object' &&
        !Array.isArray(inventory),
        'Equipment identity requires inventory'
    );

    assert(
        isCrewEquipment(item),
        'Only crew-wearable equipment receives permanent identity'
    );

    assert(
        item.equipmentId == null &&
        item.equipmentIdentityVersion == null,
        'Equipment already has an established identity'
    );

    validateEquipmentProvenance(provenance);

    item.equipmentId = allocateEquipmentId(inventory);
    item.equipmentIdentityVersion = EQUIPMENT_IDENTITY_VERSION;
    item.provenance = provenance ? clone(provenance) : null;
    item.refitCount = 0;
    item.refitZones = [];

    validateEquipmentIdentity(item);

    return item;
}

/*
 * Record a successful refit without storing an ever-growing ledger
 * of obsolete Matrix strengths or every Blacksmith transaction.
 *
 * Total refits and distinct refit regions support separate future
 * achievement conditions. This does not replace any item stats or
 * consume material; the Blacksmith owns the complete transaction.
 */
export function recordEquipmentRefit(item, zone) {
    validateEquipmentIdentity(item);

    assert(
        Number.isSafeInteger(zone) && zone >= 1,
        'Invalid equipment refit region'
    );

    assert(
        item.refitCount < Number.MAX_SAFE_INTEGER,
        'Equipment refit count is exhausted'
    );

    item.refitCount += 1;

    if (!item.refitZones.includes(zone)) {
        item.refitZones.push(zone);
    }

    return item;
}

/*
 * Validation boundary for permanent equipment identity.
 *
 * Every owned item receives its identity when manufactured or
 * displaced, so this pass only verifies saved identities: valid
 * shape, no duplicates, and a sequence that cannot reuse an owned
 * ID. Pre-identity legacy items are unsupported (fresh campaigns
 * only; see the save compatibility policy in index.js).
 */
export function normalizeEquipmentIdentities(state) {
    const inventory = state?.inventory;
    const gear = state?.crew?.gear;

    assert(
        inventory &&
            gear?.tansy &&
            gear?.qtik &&
            Array.isArray(inventory.bagReserves),
        'Equipment identity requires crew gear and bag reserves'
    );

    const seen = new Set();
    let maxSequence = 0;

    const verify = (item, label) => {
        maxSequence = Math.max(
            maxSequence,
            validateEquipmentIdentity(item)
        );

        assert(
            !seen.has(item.equipmentId),
            `Duplicate owned equipment ID: ${item.equipmentId}`
        );

        seen.add(item.equipmentId);
        assert(
            item.owner && item.slot,
            `${label} is missing its owner or slot`
        );
    };

    for (const [owner, slots] of [
        ['tansy', TANSY_SLOTS],
        ['qtik', QTIK_SLOTS]
    ]) {
        for (const slot of slots) {
            const item = gear[owner][slot];

            if (
                !item ||
                typeof item !== 'object' ||
                Array.isArray(item) ||
                Object.keys(item).length === 0
            ) {
                continue;
            }

            assert(
                isCrewEquipment(item),
                `Invalid wearable equipment in ${owner}.${slot}`
            );

            assert(
                item.owner === owner && item.slot === slot,
                `Equipped item identity does not match ${owner}.${slot}`
            );

            verify(item, `${owner}.${slot}`);
        }
    }

    for (const item of inventory.bagReserves) {
        if (isCrewEquipment(item)) {
            verify(item, 'Bag Reserves');
        }
    }

    assert(
        Number.isSafeInteger(inventory.nextEquipmentId ?? 1) &&
            (inventory.nextEquipmentId ?? 1) >= 1 &&
            (inventory.nextEquipmentId ?? 1) > maxSequence,
        'Equipment identity sequence is invalid or would reuse an owned ID'
    );

    return false;
}

/**
 * Note on Low-Stat Finishes:
 * Reinforced (primary < 3) and Superior (primary 3-4) are currently intended to
 * allow "free" or "low-value" trade-offs. While Superior may grant minimal
 * primary stat gain (rounding flat) for a 50% price hike, this is a calculated
 * player choice based on the UI preview. Logic is preserved as-is per design.
 */
export function gearAllocation(
    owner,
    slot,
    rawStat,
    qualityRoll = 2
) {

    assert(
        Number.isInteger(rawStat) && rawStat > 0,
        'Gear rawStat must be a positive integer'
    );

    const multiplier =
        GEAR_QUALITY_MULTIPLIERS[qualityRoll];

    assert(
        Number.isFinite(multiplier),
        `Unsupported gear quality roll: ${qualityRoll}`
    );

    const profile = gearProfile(owner, slot);
    const allocation = emptyGearBonus();

    for (const [key, unitsPerPoint] of Object.entries(profile)) {
        const value = Number(unitsPerPoint) * rawStat;

        if (key === 'atk') allocation.atk = roundGearBonus(value);
        if (key === 'def') allocation.def = roundGearBonus(value);
        if (key === 'hp') allocation.hp = roundGearBonus(value);
        if (key === 'luk') allocation.luk = roundGearBonus(value);
    }

    const key = profile.atk ? 'atk' : profile.def ? 'def' : 'luk';
    const primary = allocation[key];
    const hp = allocation.hp;
    const exchange = owner === 'qtik' ? 7.5 : key === 'atk' ? 3 : 5;
    const shift = Math.max(1, Math.round(primary * 0.12));
    const hpStep = Math.max(1, Math.round(hp * 0.10));

    // Four bounded finishes. The Blacksmith retains the standard profile.
    if (qualityRoll === 1) {
        const trade = Math.min(shift, Math.floor(primary / 3));
        allocation[key] -= trade;
        allocation.hp += trade ? Math.round(trade * exchange) : hpStep;
    } else if (qualityRoll === 3) {
        // A primary-stat finish must never charge an HP cost
        // unless the corresponding improvement can be granted.
        const trade = Math.min(
            shift,
            Math.floor((hp - 1) / exchange)
        );

        if (trade > 0) {
            allocation[key] += trade;
            allocation.hp = Math.max(
                1,
                hp - Math.round(trade * exchange)
            );
        }
    } else if (qualityRoll === 4) {

        allocation[key] = Math.max(primary, Math.round(primary * multiplier));
        allocation.hp += hpStep;
        if (allocation[key] === primary && primary < 3) allocation.hp++;
    }

    return allocation;
}

export function gearBonus(owner, slot, item) {

    // Empty or absent slots contribute nothing.
    if (
        item === null ||
        item === undefined ||
        typeof item !== 'object' ||
        Array.isArray(item) ||
        Object.keys(item).length === 0
    ) {
        return emptyGearBonus();
    }

    /*
     * Every owned item saves its resolved allocation at manufacture or
     * refit time. The saved allocation is authoritative: stats never
     * change because the crew entered another region or a formula was
     * tuned. Pre-allocation legacy items are unsupported (fresh
     * campaigns only; see the save compatibility policy in index.js).
     */
    assert(
        item.allocation &&
            typeof item.allocation === 'object' &&
            !Array.isArray(item.allocation),
        `${owner}.${slot} equipment requires a saved allocation`
    );

    return {
        atk: Number(item.allocation.atk || 0),
        def: Number(item.allocation.def || 0),
        hp: Number(item.allocation.hp || 0),
        luk: Number(item.allocation.luk || 0)
    };
}

/*
 * KEYSTONE TRINKET & FINESSE (LUK) SCALING MATH
 *
 * Random crits were removed to eliminate feast-or-famine RNG. Their budget
 * lives in 4 build-defining Keystone Trinkets (2 for Tansy `neck`, 2 for
 * Q'tik `amulet`), keeping their full modular slot stats (HP/FIN or HP/DEF):
 *   - Tansy: Magpie's Fang (hidden post-victory Aether Matrix salvage gauge)
 *     vs. Umbral Ward (sacrifices 1 loose weasel to absorb damage aimed at
 *     Tansy — never heals).
 *   - Q'tik: Thorns Ward (DEF-scaled frontline reflect) vs. Permafrost Seal
 *     (+1 Ice Patch charge; Ice Patch suppresses enemy roll-6 spikes on Ex2–3).
 *
 * Umbral Ward scales linearly with trinket stat and Finesse, matching
 * Thorns Ward's linear DEF scaling with no level-up decay or plateau:
 *   absorb = round(trinketStat * 1.5 + FIN * 0.30)
 *
 * Magpie's Fang compares its raw stat and Tansy's Finesse against the
 * current region's saved equipmentLevel (never crew level, so leveling up
 * mid-region never drags salvage backwards). Pushing Finesse past the
 * region's balanced baseline uses a steeper slope to reward FIN
 * specialization on both salvage speed and Rare Matrix odds.
 */

export function equippedTrinket(crew, owner) {
    const slot = owner === 'tansy' ? 'neck' : 'amulet';
    const item = crew?.gear?.[owner]?.[slot];
    const stat = Number(item?.stat ?? item?.rawStat ?? 0);
    return item?.trinket?.id && stat > 0 ? item : null;
}

export function trinketBudget(item, luk) {
    const stat = Number(item?.stat ?? item?.rawStat ?? 0);
    if (!item?.trinket?.id || stat <= 0) return 0;
    const safeLuk = Math.max(0, Number(luk || 0));
    return Math.max(1, Math.round(stat * 1.5 + safeLuk * 0.30));
}

export function magpieSalvageProfile(item, luk, equipmentLevel = 1) {
    const stat = Number(item?.stat ?? item?.rawStat ?? 0);
    const safeEquipLv = Math.max(1, Math.floor(Number(equipmentLevel || 1)));
    const unc = lootStatFromRarity('uncommon', safeEquipLv);
    const rare = lootStatFromRarity('rare', safeEquipLv);
    const epic = lootStatFromRarity('epic', safeEquipLv);
    const baselineFin = Math.max(
        1,
        Math.round(6.5 * unc + Math.floor(Math.max(1, safeEquipLv - 1) / 2))
    );

    if (item?.trinket?.id !== 'magpie_fang' || stat <= 0) {
        return {
            grade: 0,
            baselineFin,
            finRatio: 0,
            packRateTenths: 0,
            packRate: 0,
            eliteRate: 0,
            bossRate: 0,
            rareChance: 0
        };
    }

    let grade;
    if (stat <= unc) {
        grade = stat / unc;
    } else if (stat <= rare) {
        grade = 1 + (stat - unc) / (rare - unc);
    } else if (stat <= epic) {
        grade = 2 + (stat - rare) / (epic - rare);
    } else {
        grade = 3 + (stat - epic) / Math.max(1, epic - rare);
    }

    const safeLuk = Math.max(0, Number(luk || 0));
    const finRatio = safeLuk / baselineFin;

    const gradeRate = 4 + 4 * grade;
    const finRate = finRatio <= 1
        ? 10 * finRatio
        : 10 + 14 * (finRatio - 1);
    const packRateTenths = Math.max(10, Math.round((gradeRate + finRate) * 10));

    const gradeRare = 12 * grade;
    const finRare = finRatio <= 1
        ? 10 * finRatio
        : 10 + 35 * (finRatio - 1);
    const rareChance = Math.min(100, Math.max(1, Math.round(gradeRare + finRare)));

    return {
        grade,
        baselineFin,
        finRatio,
        packRateTenths,
        packRate: packRateTenths / 10,
        eliteRate: (packRateTenths * 2) / 10,
        bossRate: (packRateTenths * 3) / 10,
        rareChance
    };
}

export function qtikMaxIcePatchCharges(crew) {
    return equippedTrinket(crew, 'qtik')?.trinket?.id === 'permafrost_seal' ? 2 : 1;
}

/*
 * Keystones use the same hybrid accessory budget and Blacksmith
 * finishes as other equipment slots.
 */
export function keystoneAllocation(owner, rawStat, qualityRoll = 2) {
    assert(['tansy', 'qtik'].includes(owner), 'Invalid Keystone owner');
    const slot = owner === 'tansy' ? 'neck' : 'amulet';
    return gearAllocation(owner, slot, rawStat, qualityRoll);
}

export const SHADOW_UNLOCK_LEVEL = 10;
export const QTIK_AWAKENING_LEVEL = 10;

export function qtikMaxStunCharges(level = 1) {
    return Number(level || 1) >= QTIK_AWAKENING_LEVEL ? 2 : 1;
}

export const SHADOW_SOURCE_ROLE_MAP = {
    archer: 'archer',
    mender: 'mender',
    hexer: 'hexer',
    brute: 'warder'
};

export const SHADOW_TYPE_LABELS = {
    archer: 'Shadow-Skirmisher',
    mender: 'Shadow-Mender',
    hexer: 'Shadow-Hexer',
    warder: 'Shadow-Warder'
};

export function shadowTierFromLevel(level) {
    return Math.ceil(int(level, 'shadow.sourceMobLevel', 1) / 5);
}

export function shadowSummaryText(type, tier) {
    if (type === 'archer') {
        return '+5 ATK · Hit-and-run (immune to Carapace & Cleave · 3 slots)';
    }

    if (type === 'mender') {
        return `Drains ${1 + tier} HP/exch to lowest-HP% ally · 1 cleanse/turn (3 slots)`;
    }
    if (type === 'hexer') {
        return `−${2 * tier} Target DEF · No direct ATK (3 slots)`;
    }
    if (type === 'warder') {
        const bleedRed = Math.floor((tier + 1) / 2);
        return `−${bleedRed} Frontline Bleed · 1/fight lethal save (3 slots)`;
    }
    return '';
}

export function detectPostCombatShadowImprints(state) {
    if ((state.crew?.level || 1) < SHADOW_UNLOCK_LEVEL) return null;
    const foes = state.encounter?.foes || [];
    if (!foes.length) return null;

    const bestByType = new Map();
    for (const foe of foes) {
        const shadowType = SHADOW_SOURCE_ROLE_MAP[foe.role];
        if (!shadowType) continue;
        const prev = bestByType.get(shadowType) || 0;
        if (foe.level > prev) bestByType.set(shadowType, foe.level);
    }

    const deck = state.crew.shadows?.deck || [];
    const imprints = [];

    for (const [type, sourceMobLevel] of bestByType.entries()) {
        const existing = deck.find(entry => entry.type === type);
        const tier = shadowTierFromLevel(sourceMobLevel);

        if (!existing) {
            imprints.push({
                type,
                shadowId: `shadow-${type}`,
                sourceMobLevel,
                shadowTier: tier,
                isNew: true,
                previousLevel: null,
                previousTier: null
            });
        } else if (type !== 'archer') {
            const prevTier = shadowTierFromLevel(existing.sourceMobLevel);
            if (tier > prevTier) {
                imprints.push({
                    type,
                    shadowId: existing.id,
                    sourceMobLevel,
                    shadowTier: tier,
                    isNew: false,
                    previousLevel: existing.sourceMobLevel,
                    previousTier: prevTier
                });
            }
        }
    }

    if (imprints.length === 0) return null;

    return {
        encounterId: state.encounter.id,
        zone: state.encounter.zone,
        imprints
    };
}

export function shadowMechanics(crew) {
    const active = crew.shadows?.active || [];
    const deck = crew.shadows?.deck || [];
    assert(Array.isArray(active) && Array.isArray(deck),
        'Shadow deck and active shadows must be arrays');

    const result = {
        slots: 0, attack: 0, archerAttack: 0,
        menderDrain: 0, hexStrip: 0, bruteReduction: 0
    };
    const ids = new Set();
    const uniqueRoles = new Set();

    for (const shadow of active) {
        assert(shadow && typeof shadow.id === 'string' && !ids.has(shadow.id),
            'Active shadows need unique deck IDs');
        ids.add(shadow.id);

        const entry = deck.find(item => item.id === shadow.id);
        assert(entry && entry.type === shadow.type &&
            entry.sourceMobLevel === shadow.sourceMobLevel,
            `Active shadow ${shadow.id} must match its deck entry`);

        const count = int(shadow.count, `${shadow.id}.count`, 1);
        const tier = shadowTierFromLevel(shadow.sourceMobLevel);
        assert(shadow.shadowTier === tier,
            `${shadow.id} has an incorrect Shadow Tier`);

        if (shadow.type !== 'archer') {
            assert(count === 1 && !uniqueRoles.has(shadow.type),
                `Only one active Shadow ${shadow.type} is allowed`);
            uniqueRoles.add(shadow.type);
        }

        result.slots += 3 * count;
        if (shadow.type === 'archer') {
            // 5 ATK per Shadow-Ranged (~83% of 3 loose weasels' 6 ATK): always the
            // safe ranged trade-off without overtaking loose-weasel DPS.
            result.archerAttack += count * 5;
            result.attack += count * 5;
        } else if (shadow.type === 'mender') {
            result.menderDrain += 1 + tier;
        } else if (shadow.type === 'hexer') {
            // Utility Shadow: sacrifices direct summon damage
            // in exchange for weakening enemy defenses.
            result.hexStrip += 2 * tier;
        } else if (shadow.type === 'warder') {
            // Utility Shadow: sacrifices direct summon damage
            // in exchange for bolstering crew defenses.
            result.bruteReduction += Math.floor((tier + 1) / 2);
        } else {
            throw new Error(`Unsupported active shadow type: ${shadow.type}`);
        }
    }
    return result;
}

/*
 * ACHIEVEMENT REWARD ARCHITECTURE
 *
 * Unlocked achievement IDs remain the permanent source of truth
 * on state.crew.achievements. Derived benefit totals are not saved.
 *
 * Three independent reward families:
 *
 * achievementBonuses(crew)
 *     Flat combat attributes used by derived().
 *
 * achievementPrivileges(crew)
 *     Permanent non-combat System privileges, additive percentages,
 *     capacity increases and Blacksmith finish unlocks.
 *
 * achievementUnlockRewards(achievements)
 *     Detached one-time payments for genuinely new unlocks only.
 *     Never calculate these from the full earned achievement list.
 *
 * Separating these paths keeps commerce and treasure calculations
 * out of the combat-stat hot path. None of these readers advances
 * RNG, changes inventory or pays rewards.
 *
 * Tiered entries share a `chain` key so the Unearned drawer and
 * chat table can display only the next chaseable rung.
 */

/*
 * Landmark progression counts unique, replay-safe travel discovery
 * receipts. The saved stats counter never decreases.
 */
export function landmarkProgress(state) {
    const discoveries = Object.values(state?.travelSteps || {})
        .filter(step => step?.event === 'point_of_interest')
        .length;

    return Math.max(
        Number(state?.stats?.landmarks || 0),
        discoveries
    );
}

export function achievementBonuses(crew) {
    const unlocked = new Set(
        Array.isArray(crew?.achievements)
            ? crew.achievements
            : []
    );

    const totals = {
        qtikHp: 0,
        tansyHp: 0,
        atk: 0,
        def: 0,
        luk: 0
    };

    /*
     * Combat attributes are deliberately flat. Merchant privileges,
     * XP modifiers and starter supplies never enter this calculation.
     */
    for (const ach of AETHERMOOR_ACHIEVEMENTS) {
        if (!unlocked.has(ach.id) || !ach.bonus) {
            continue;
        }

        const sharedHp = Number(ach.bonus.hp || 0);

        totals.qtikHp +=
            sharedHp + Number(ach.bonus.qtikHp || 0);

        totals.tansyHp +=
            sharedHp + Number(ach.bonus.tansyHp || 0);

        totals.atk += Number(ach.bonus.atk || 0);
        totals.def += Number(ach.bonus.def || 0);
        totals.luk += Number(ach.bonus.luk || 0);
    }

    return totals;
}

/*
 * ================================================================
 * PERMANENT SYSTEM PRIVILEGES
 * ================================================================
 *
 * All numeric privileges use non-negative whole units:
 *
 *     5% XP                         -> 5
 *     3 percentage points of chance -> 3
 *     1 additional listing slot    -> 1
 *
 * The achievement catalog supplies individual rewards.
 * ACHIEVEMENT_PRIVILEGES supplies their labels, units and caps.
 *
 * Returned objects are detached, ordinary JavaScript data suitable
 * for UI previews and diagnostics. They are never persisted as an
 * alternative source of truth.
 */

function privilegeInteger(value, label, minimum = 0) {
    assert(
        Number.isSafeInteger(value) && value >= minimum,
        `${label} must be a safe integer >= ${minimum}`
    );

    return value;
}

function privilegeDefinition(key) {
    assert(
        typeof key === 'string' &&
        Object.hasOwn(ACHIEVEMENT_PRIVILEGES, key),
        `Unknown achievement privilege: ${key}`
    );

    const definition = ACHIEVEMENT_PRIVILEGES[key];

    privilegeInteger(
        definition.cap,
        `${key} cumulative cap`
    );

    return definition;
}

/*
 * Shared finish validation. A valid finish ID describes an existing
 * gearAllocation() outcome, not a free-form equipment modifier.
 */
export function equipmentFinishDefinition(id = 'standard') {
    assert(
        typeof id === 'string' &&
        Object.hasOwn(EQUIPMENT_FINISHES, id),
        `Unknown equipment finish: ${id}`
    );

    const definition = EQUIPMENT_FINISHES[id];

    assert(
        definition.id === id &&
        Number.isInteger(definition.qualityRoll) &&
        Object.hasOwn(
            GEAR_QUALITY_MULTIPLIERS,
            definition.qualityRoll
        ),
        `Invalid allocation for equipment finish: ${id}`
    );

    privilegeInteger(
        definition.pricePct,
        `${id} finish price percentage`,
        100
    );

    return definition;
}

/*
 * Derive permanent non-combat privileges from earned IDs.
 *
 * Duplicate saved IDs cannot multiply a benefit.
 * Unknown historical achievement IDs contribute nothing.
 * Duplicate finish unlocks collapse into one permanent privilege.
 *
 * Unknown privilege keys on a catalog definition are errors:
 * silently ignoring a misspelling would advertise a reward that
 * the player can never actually receive.
 */
export function achievementPrivileges(crew) {
    const unlocked = new Set(
        Array.isArray(crew?.achievements)
            ? crew.achievements
            : []
    );

    const totals = Object.fromEntries(
        Object.keys(ACHIEVEMENT_PRIVILEGES)
            .map(key => [key, 0])
    );

    const finishes = new Set();

    for (const ach of AETHERMOOR_ACHIEVEMENTS) {
        if (!unlocked.has(ach.id)) {
            continue;
        }

        const privileges = ach.bonus?.privileges;

        if (privileges == null) {
            continue;
        }

        assert(
            typeof privileges === 'object' &&
            !Array.isArray(privileges),
            `Invalid privileges on achievement ${ach.id}`
        );

        for (const [key, value] of Object.entries(privileges)) {
            if (key === 'finishes') {
                assert(
                    Array.isArray(value),
                    `Invalid finish unlocks on achievement ${ach.id}`
                );

                for (const id of value) {
                    const finish = equipmentFinishDefinition(id);

                    if (!finish.alwaysAvailable) {
                        finishes.add(id);
                    }
                }

                continue;
            }

            const definition = privilegeDefinition(key);

            const amount = privilegeInteger(
                value,
                `${ach.id}.${key}`
            );

            totals[key] = Math.min(
                definition.cap,
                totals[key] + amount
            );
        }
    }

    /*
     * Use catalog order rather than achievement acquisition order.
     * Character sheets and Blacksmith menus remain consistent.
     *
     * Standard is deliberately absent from earned finishes because
     * it is a default service, not an achievement reward.
     */
    totals.finishes = Object.keys(EQUIPMENT_FINISHES)
        .filter(id => finishes.has(id));

    return totals;
}

/*
 * ================================================================
 * EQUIPMENT FINISH AVAILABILITY
 * ================================================================
 *
 * Authorization and mechanical usefulness are separate questions.
 * Unlocking Specialized does not guarantee that a particular S2
 * item has enough HP to exchange for another primary attribute.
 *
 * The Blacksmith must never charge extra for a finish that resolves
 * to an allocation already available at a lower price.
 */

export function equipmentFinishUnlocked(
    crew,
    finishId,
    privileges = null
) {
    const finish = equipmentFinishDefinition(finishId);

    if (finish.alwaysAvailable) {
        return true;
    }

    const benefits = privileges ?? achievementPrivileges(crew);

    return benefits.finishes.includes(finishId);
}

function sameGearAllocation(first, second) {
    return ['atk', 'def', 'hp', 'luk'].every(
        key => first[key] === second[key]
    );
}

/*
 * Return purchasable equipment finishes with their exact allocations.
 *
 * Resolve Standard first, then compare unlocked alternatives in order
 * of labor cost. Identical allocations retain their cheapest available
 * finish. Catalog order breaks equal-price ties.
 *
 * All 13 crew slots (including Keystone Trinkets) share the same
 * unlocked finish pool and redundancy rules.
 *
 * This function is read-only and suitable for both live transaction
 * validation and UI previews.
 */
export function availableEquipmentFinishes(
    crew,
    owner,
    slot,
    rawStat,
    privileges = null
) {
    privilegeInteger(
        rawStat,
        'Equipment finish raw stat',
        1
    );

    assert(
        owner === 'tansy' || owner === 'qtik',
        `Invalid equipment finish owner: ${owner}`
    );

    const slots = owner === 'tansy'
        ? TANSY_SLOTS
        : QTIK_SLOTS;

    assert(
        slots.includes(slot),
        `Invalid equipment finish slot: ${owner}.${slot}`
    );

    const benefits = privileges ?? achievementPrivileges(crew);
    const candidates = Object.keys(EQUIPMENT_FINISHES)
        .map(id => equipmentFinishDefinition(id))
        .filter(finish =>
            equipmentFinishUnlocked(
                crew,
                finish.id,
                benefits
            )
        )
        .sort((first, second) =>
            first.pricePct - second.pricePct
        );

    const available = [];

    for (const finish of candidates) {
        const allocation = gearAllocation(
            owner,
            slot,
            rawStat,
            finish.qualityRoll
        );

        const redundant = available.some(entry =>
            sameGearAllocation(
                entry.allocation,
                allocation
            )
        );

        if (redundant) {
            continue;
        }

        available.push({
            ...finish,
            allocation
        });
    }

    assert(
        available.some(entry => entry.id === 'standard'),
        'Standard equipment finish must remain available'
    );

    return available;
}

/*
 * Resolve only an actually available finish.
 *
 * The Blacksmith transaction must call this helper instead of
 * trusting a finish ID or allocation supplied by the UI.
 */
export function resolveEquipmentFinish(
    crew,
    owner,
    slot,
    rawStat,
    finishId = 'standard',
    privileges = null
) {
    equipmentFinishDefinition(finishId);

    const available = availableEquipmentFinishes(
        crew,
        owner,
        slot,
        rawStat,
        privileges
    );

    const selected = available.find(
        entry => entry.id === finishId
    );

    assert(
        selected,
        `The ${finishId} finish is locked, unavailable or redundant for this item`
    );

    return selected;
}

/*
 * ================================================================
 * ADDITIVE PERCENTAGE ARITHMETIC
 * ================================================================
 *
 * Always combine applicable percentage bonuses before applying
 * them to an aggregate base amount.
 *
 * Examples:
 * - Sum combat XP for the defeated roster before applying XP perks.
 * - Sum the value of a Matrix sale before applying resale perks.
 * - Combine reputation and commission discounts before pricing.
 *
 * Multipliers must never be applied sequentially to the same base.
 * Prices and payouts use integer silver or XP, rounded once.
 *
 * These helpers do not replace the underlying source formulas.
 */

export function percentageBonusAmount(base, percentage) {
    privilegeInteger(
        base,
        'Percentage bonus base'
    );

    privilegeInteger(
        percentage,
        'Percentage bonus'
    );

    const product = base * percentage;

    assert(
        Number.isSafeInteger(product),
        'Percentage bonus exceeds safe integer range'
    );

    return Math.round(product / 100);
}

export function amountWithPercentageBonus(base, percentage) {
    const bonus = percentageBonusAmount(
        base,
        percentage
    );

    return privilegeInteger(
        base + bonus,
        'Amount after percentage bonus'
    );
}

/*
 * Shared price reduction. The caller supplies the combined discount
 * after applying the appropriate service-specific cap.
 *
 * Retain existing merchant rounding toward the player's benefit.
 * Positive-priced services never become free through rounding.
 */
export function discountedSilverCost(baseCost, discountPct) {
    privilegeInteger(
        baseCost,
        'Base silver cost',
        1
    );

    privilegeInteger(
        discountPct,
        'Silver discount'
    );

    assert(
        discountPct < 100,
        'A silver discount must be below 100%'
    );

    const product = baseCost * (100 - discountPct);

    assert(
        Number.isSafeInteger(product),
        'Discounted silver cost exceeds safe integer range'
    );

    return Math.max(
        1,
        Math.floor(product / 100)
    );
}

/*
 * ================================================================
 * XP PRIVILEGES
 * ================================================================
 *
 * The source-specific bonus and All XP bonus are additive.
 * The source remains explicit so a completed contract does not
 * become combat XP merely because its objective was a fight.
 *
 * Earned XP amounts and crew XP penalties are separate operations.
 * Never apply achievement XP improvements to a death penalty or
 * to nextXp(), which defines the level threshold itself.
 */
const XP_PRIVILEGE_BY_SOURCE = {
    combat: 'combatXpPct',
    contract: 'contractXpPct',
    landmark: 'landmarkXpPct',
    other: null
};

export function achievementXpBonusPct(
    crew,
    source,
    privileges = null
) {
    assert(
        typeof source === 'string' &&
        Object.hasOwn(XP_PRIVILEGE_BY_SOURCE, source),
        `Unknown XP privilege source: ${source}`
    );

    const benefits = privileges ?? achievementPrivileges(crew);

    const sourceKey = XP_PRIVILEGE_BY_SOURCE[source];

    const allXp = privilegeInteger(
        benefits.allXpPct,
        'All XP privilege'
    );

    const sourceXp = sourceKey
        ? privilegeInteger(
            benefits[sourceKey],
            `${source} XP privilege`
        )
        : 0;

    return Math.min(
        SYSTEM_PRIVILEGE_RULES.maxCombinedXpPct,
        allXp + sourceXp
    );
}

/*
 * A detached XP quotation separates the original reward from the
 * permanent System benefit for receipts and future UI inspection.
 *
 * Combat callers supply the complete encounter XP, after ordinary
 * level-gap adjustments and before any achievement XP modifiers.
 */
export function achievementXpQuote(
    crew,
    baseXp,
    source,
    privileges = null
) {
    privilegeInteger(
        baseXp,
        'Base XP reward'
    );

    const bonusPct = achievementXpBonusPct(
        crew,
        source,
        privileges
    );

    const totalXp = amountWithPercentageBonus(
        baseXp,
        bonusPct
    );

    return {
        source,
        baseXp,
        bonusPct,
        bonusXp: totalXp - baseXp,
        totalXp
    };
}

/*
 * ================================================================
 * BLACKSMITH AND CAPACITY PRIVILEGES
 * ================================================================
 *
 * Reputation belongs to the current settlement.
 * Achievement privileges belong to the crew permanently.
 *
 * Combine them additively without allowing either source to
 * bypass the shared Blacksmith discount ceiling.
 */

export function blacksmithDiscountPct(
    crew,
    reputationPct = 0,
    privileges = null
) {
    privilegeInteger(
        reputationPct,
        'Blacksmith reputation discount'
    );

    const benefits = privileges ?? achievementPrivileges(crew);

    const achievementPct = privilegeInteger(
        benefits.commissionDiscountPct,
        'Blacksmith achievement discount'
    );

    return Math.min(
        SYSTEM_PRIVILEGE_RULES.maxCombinedSmithDiscountPct,
        reputationPct + achievementPct
    );
}

export function tradeListingCapacity(
    crew,
    privileges = null
) {
    const benefits = privileges ?? achievementPrivileges(crew);

    return (
        SYSTEM_PRIVILEGE_RULES.baseTradeListings +
        privilegeInteger(
            benefits.extraTradeListings,
            'Additional Aether-Net listings'
        )
    );
}

export function concurrentRumorCapacity(
    crew,
    privileges = null
) {
    const benefits = privileges ?? achievementPrivileges(crew);

    return (
        SYSTEM_PRIVILEGE_RULES.baseConcurrentRumors +
        privilegeInteger(
            benefits.extraRumors,
            'Additional concurrent rumors'
        )
    );
}

export function startingReputationSteps(
    crew,
    privileges = null
) {
    const benefits = privileges ?? achievementPrivileges(crew);

    return privilegeInteger(
        benefits.startingRepSteps,
        'Starting reputation steps'
    );
}

/*
 * ================================================================
 * ONE-TIME ACHIEVEMENT REWARDS
 * ================================================================
 *
 * Input is the newly unlocked achievement definitions from one
 * successful evaluation, never the crew's complete earned ID list.
 *
 * This is a reward planner, not a payment transaction. It does not
 * inspect campaign state, update the purse or modify inventory.
 *
 * Equipment, Matrices and random treasure are deliberately excluded.
 * Starter supplies use explicitly identified consumable definitions
 * rather than being generated from the current regional stock.
 *
 * The eventual payment transaction belongs to the same detached
 * state and serialized save as the achievement unlock itself.
 */

export function achievementUnlockRewards(achievements) {
    assert(
        Array.isArray(achievements),
        'Achievement unlock rewards require newly unlocked definitions'
    );

    const seen = new Set();
    const consumables = new Map();

    let silver = 0;

    for (const achievement of achievements) {
        assert(
            achievement &&
            typeof achievement.id === 'string' &&
            achievement.id.length > 0,
            'Achievement unlock reward requires a valid achievement ID'
        );

        if (seen.has(achievement.id)) {
            continue;
        }

        seen.add(achievement.id);

        const once = achievement.bonus?.once;

        if (once == null) {
            continue;
        }

        assert(
            typeof once === 'object' &&
            !Array.isArray(once) &&
            Object.keys(once).every(key =>
                ['silver', 'consumables'].includes(key)
            ),
            `Invalid one-time reward on achievement ${achievement.id}`
        );

        if (once.silver !== undefined) {
            const amount = privilegeInteger(
                once.silver,
                `${achievement.id} silver reward`,
                1
            );

            silver = privilegeInteger(
                silver + amount,
                'Combined achievement silver reward'
            );
        }

        if (once.consumables === undefined) {
            continue;
        }

        assert(
            Array.isArray(once.consumables),
            `Invalid consumables on achievement ${achievement.id}`
        );

        for (const entry of once.consumables) {
            assert(
                entry &&
                typeof entry.id === 'string' &&
                Boolean(consumableDefinition(entry.id)),
                `Unknown starter consumable on achievement ${achievement.id}`
            );

            const quantity = privilegeInteger(
                entry.quantity,
                `${achievement.id}.${entry.id} quantity`,
                1
            );

            const combined = privilegeInteger(
                (consumables.get(entry.id) || 0) + quantity,
                `${entry.id} combined achievement quantity`,
                1
            );

            consumables.set(
                entry.id,
                combined
            );
        }
    }

    return {
        silver,
        consumables: [...consumables.entries()]
            .map(([id, quantity]) => ({
                id,
                quantity
            }))
    };
}

/*
 * ================================================================
 * SHARED PRIVILEGE PRESENTATION
 * ================================================================
 *
 * Individual achievement descriptions and consolidated earned
 * privilege summaries use the same terminology and numeric units.
 * Probability bonuses explicitly identify percentage POINTS.
 */

export function formatAchievementPrivilege(key, value) {
    const definition = privilegeDefinition(key);

    privilegeInteger(
        value,
        `${key} displayed privilege`
    );

    if (definition.unit === 'percent') {
        return `+${value}% ${definition.label}`;
    }

    if (definition.unit === 'percentage_points') {
        const unit = value === 1
            ? 'percentage point'
            : 'percentage points';

        return `+${value} ${unit} to ${definition.label}`;
    }

    if (definition.unit === 'count') {
        return `+${value} ${definition.label}`;
    }

    throw new Error(
        `Unknown achievement privilege unit: ${definition.unit}`
    );
}

/*
 * Consolidated permanent privilege readout.
 *
 * Return structured rows rather than HTML so the character sheet,
 * achievement window and copyable chat summary can share the data
 * without duplicating formatting or achievement evaluation.
 *
 * One-time rewards are deliberately omitted: receiving a potion
 * once is not a permanent ability to generate potions.
 */
export function achievementPrivilegeRows(
    crew,
    privileges = null
) {
    const benefits = privileges ?? achievementPrivileges(crew);
    const rows = [];

    for (const [key, definition] of Object.entries(
        ACHIEVEMENT_PRIVILEGES
    )) {
        const value = benefits[key];

        if (value <= 0) {
            continue;
        }

        rows.push({
            key,
            category: definition.category,
            label: definition.label,
            unit: definition.unit,
            value,
            cap: definition.cap,
            text: formatAchievementPrivilege(key, value)
        });
    }

    for (const id of benefits.finishes) {
        const finish = equipmentFinishDefinition(id);

        rows.push({
            key: `finish:${id}`,
            category: 'blacksmith',
            label: finish.label,
            unit: 'unlock',
            value: true,
            text: `${finish.label} finish unlocked`
        });
    }

    return rows;
}

export function formatAchievementBonus(bonus) {
    if (!bonus) {
        return 'None';
    }

    const parts = [];

    /*
     * Flat combat attributes.
     *
     * Preserve the existing familiar labels while allowing a future
     * achievement to combine shared and individual HP rewards.
     */
    const sharedHp = Number(bonus.hp || 0);

    const qtikHp =
        sharedHp + Number(bonus.qtikHp || 0);

    const tansyHp =
        sharedHp + Number(bonus.tansyHp || 0);

    if (qtikHp > 0 && qtikHp === tansyHp) {
        parts.push(`+${qtikHp} Crew MaxHP`);
    } else {
        if (qtikHp > 0) {
            parts.push(`+${qtikHp} Q'tik MaxHP`);
        }

        if (tansyHp > 0) {
            parts.push(`+${tansyHp} Tansy MaxHP`);
        }
    }

    if (bonus.atk) {
        parts.push(`+${bonus.atk} ATK`);
    }

    if (bonus.def) {
        parts.push(`+${bonus.def} DEF`);
    }

    if (bonus.luk) {
        parts.push(`+${bonus.luk} FIN`);
    }

    /*
     * Permanent non-combat System privileges.
     */
    const privileges = bonus.privileges;

    if (privileges != null) {
        assert(
            typeof privileges === 'object' &&
            !Array.isArray(privileges),
            'Invalid achievement privilege presentation'
        );

        for (const [key, value] of Object.entries(privileges)) {
            if (key === 'finishes') {
                assert(
                    Array.isArray(value),
                    'Achievement finish unlocks must be an array'
                );

                const finishes = [...new Set(value)]
                    .map(id => equipmentFinishDefinition(id))
                    .filter(finish => !finish.alwaysAvailable)
                    .map(finish => finish.label);

                if (finishes.length > 0) {
                    const suffix = finishes.length === 1
                        ? 'finish'
                        : 'finishes';

                    parts.push(
                        `Unlock ${finishes.join(' & ')} ${suffix}`
                    );
                }

                continue;
            }

            const text = formatAchievementPrivilege(
                key,
                value
            );

            if (value > 0) {
                parts.push(text);
            }
        }
    }

    /*
     * One-time rewards are visibly distinguished from permanent
     * benefits. Formatting must never issue the rewards.
     */
    if (bonus.once != null) {
        const payment = achievementUnlockRewards([{
            id: 'reward-preview',
            bonus
        }]);

        if (payment.silver > 0) {
            parts.push(
                `${payment.silver} Silver (once)`
            );
        }

        for (const entry of payment.consumables) {
            const definition = consumableDefinition(entry.id);

            parts.push(
                `${definition.name} ×${entry.quantity} (once)`
            );
        }
    }

    return parts.join(', ') || 'None';
}

export function derived(crew) {
    assert(crew && typeof crew === 'object', 'Crew state is required');
    const level = int(crew.level, 'crew.level', 1);
    assert(crew.weasels, 'Crew weasel state is required');

    const weasels = int(crew.weasels.active, 'weasels.active');
    const totalSlots = 3 + Math.floor(level / 2);
    const shadows = shadowMechanics(crew);
    assert(weasels + shadows.slots <= totalSlots,
        `Active summons exceed ${totalSlots} total summon slots`);

    const totals = {
        atk: 2 * level + 2 * weasels + shadows.attack,
        def: level,
        luk: Math.floor(level / 2),
        qtikMaxHp: 125 + 25 * level,
        tansyMaxHp: 35 + 15 * level
    };

    for (const slot of TANSY_SLOTS) {
        const bonus = gearBonus('tansy', slot, crew.gear?.tansy?.[slot]);
        totals.atk += bonus.atk;
        totals.luk += bonus.luk;
        totals.tansyMaxHp += bonus.hp;
    }
    for (const slot of QTIK_SLOTS) {
        const bonus = gearBonus('qtik', slot, crew.gear?.qtik?.[slot]);
        totals.def += bonus.def;
        totals.qtikMaxHp += bonus.hp;
    }

    const achBonus = achievementBonuses(crew);
    totals.atk += achBonus.atk;
    totals.def += achBonus.def;
    totals.luk += achBonus.luk;
    totals.qtikMaxHp += achBonus.qtikHp;
    totals.tansyMaxHp += achBonus.tansyHp;

    totals.regen = Math.round(totals.qtikMaxHp / 100);
    return totals;
}

export function live(state) {
    return state.encounter.foes.filter(foe => foe.hp > 0);
}

export function roll(state, sides) {
    int(sides, 'roll sides', 1);

    /*
     * The RNG seed belongs to the saved extension state. Initialize it
     * once if this is an older save that does not have a seed yet.
     */
    if (!Number.isInteger(state.rngState) || state.rngState < 1) {
        const seed = new Uint32Array(1);

        if (globalThis.crypto?.getRandomValues) {
            globalThis.crypto.getRandomValues(seed);
            state.rngState = seed[0] || 1;
        } else {
            state.rngState =
                (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1;
        }
    }

    let x = state.rngState >>> 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;

    state.rngState = (x >>> 0) || 1;

    return 1 + (state.rngState % sides);
}

export function xpForKill(crewLevel, foe) {
    const base = mobStats(foe.level, foe.role).xpBase;
    const gap = foe.level - crewLevel;

    if (gap <= -10) return 0;
    if (gap <= -5) return Math.floor(base * 0.5);
    if (gap >= 10) return Math.floor(base * 2);
    if (gap >= 5) return Math.floor(base * 1.5);

    return base;
}

export function silverForKill(foe) {
    const base = Math.max(1, Math.floor(foe.level / 3));

    if (foe.role === 'elite') return base * 3;
    if (foe.role === 'boss') return base * 6;

    return base;
}

export function applyXp(crew, xp) {
    assert(
        Number.isInteger(xp) && xp >= 0,
        'XP reward must be a non-negative integer'
    );

    crew.xp += xp;
    const changes = [];

    while (crew.xp >= nextXp(crew.level)) {
        const before = derived(crew);
        const xpCost = nextXp(crew.level);

        crew.xp -= xpCost;
        crew.level += 1;

        if (crew.weasels) {
            const beforeMax = 3 + Math.floor((crew.level - 1) / 2);
            const afterMax = 3 + Math.floor(crew.level / 2);
            crew.weasels.max = afterMax;
            crew.weasels.active += Math.max(0, afterMax - beforeMax);
        }

        const after = derived(crew);

        // Preserve the existing level-up HP increase: maximum HP gained
        // is also added to current HP, capped at the new maximum.
        crew.qtik.hp = Math.min(
            after.qtikMaxHp,
            crew.qtik.hp + (after.qtikMaxHp - before.qtikMaxHp)
        );

        crew.tansy.hp = Math.min(
            after.tansyMaxHp,
            crew.tansy.hp + (after.tansyMaxHp - before.tansyMaxHp)
        );

        // Keep the saved readouts synchronized with derived stats.
        crew.qtik.maxHp = after.qtikMaxHp;
        crew.qtik.def = after.def;
        crew.qtik.regen = after.regen;
        crew.tansy.maxHp = after.tansyMaxHp;

        changes.push({
            level: crew.level,
            xpRemaining: crew.xp,
            nextXp: nextXp(crew.level),
            before,
            after
        });
    }
    return changes;
}

/*
 * A healing bottle's ID includes its PURCHASE zone. Its healing and price
 * are fixed from that ID, never recalculated from the crew's current zone
 * or maximum HP. The GM may give it a local cosmetic name, but cannot
 * change its mechanical grade or effect.
 *
 * Ungraded IDs remain readable as Zone 1 bottles for the current chat.
 * Cleansing Tonic retains its existing fixed utility effect and price.
 */
export const CONSUMABLE_CATALOG = {
    basic_health_potion: {
        name: 'Basic Health Potion',
        type: 'potion',
        heal: 50,
        buyPrice: 10,
        sellPrice: 2
    },
    mid_health_potion: {
        name: 'Mid-Tier Health Potion',
        type: 'potion',
        heal: 120,
        buyPrice: 20,
        sellPrice: 5
    },
    cleansing_tonic: {
        name: 'Cleansing Tonic',
        type: 'tonic',
        heal: 0,
        buyPrice: 14,
        sellPrice: 3
    }
};

export function consumableDefinition(id) {
    if (CONSUMABLE_CATALOG[id]) {
        return CONSUMABLE_CATALOG[id];
    }

    const match = typeof id === 'string'
        ? /^(basic|mid)_health_potion_z([1-9]\d*)$/.exec(id)
        : null;

    if (!match) return null;

    const zone = Number(match[2]);

    if (!Number.isSafeInteger(zone) || !ZONES[zone]) {
        return null;
    }

    const basic = match[1] === 'basic';

    return {
        name:
            `${basic ? 'Basic' : 'Mid-Tier'} Health Potion ` +
            `(${basic ? 50 * zone : 120 * zone} HP)`,
        type: 'potion',
        heal: (basic ? 50 : 120) * zone,
        buyPrice: (basic ? 10 : 20) * zone,
        sellPrice: (basic ? 2 : 5) * zone,
        purchaseZone: zone
    };
}

export function herbalistStock(zone) {
    int(zone, 'herbalist zone', 1);

    const ids = [
        `basic_health_potion_z${zone}`,
        `mid_health_potion_z${zone}`,
        'cleansing_tonic'
    ];

    return ids.map(id => ({
        id,
        ...consumableDefinition(id)
    }));
}

export function consumableDisplayName(entry) {
    const definition = consumableDefinition(entry.id);
    const base = entry.name || definition?.name || entry.id;

    if (
        definition?.type === 'potion' &&
        definition.heal > 0 &&
        !/\(\d+\s*HP\)/i.test(base)
    ) {
        return `${base} (${definition.heal} HP)`;
    }

    return base;
}

export function normalizeConsumableInventory(inventory) {
    inventory.consumables ||= [];

    assert(
        Array.isArray(inventory.consumables),
        'inventory.consumables must be an array'
    );

    for (const entry of inventory.consumables) {
        assert(
            entry &&
            typeof entry.id === 'string' &&
            consumableDefinition(entry.id),
            'Consumable inventory entry has an unknown item ID'
        );

        int(
            entry.quantity,
            `${entry.id}.quantity`,
            1
        );
    }
}

/*
 * Carried diegetic supplies are stored as an itemized array of
 * { id, text } records so GM updates apply per-item deltas instead
 * of rewriting (and accidentally truncating) the whole pack.
 */
export function normalizeSupplyId(raw) {
    return String(raw ?? '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40);
}

export function sanitizeSupplyText(raw) {
    return String(raw ?? '')
        .replace(/[\r\n]+/g, ', ')
        .replace(/[<>]/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim()
        .slice(0, 200);
}

export function deriveSupplyId(text, existingIds = new Set()) {
    const words = sanitizeSupplyText(text)
        .toLowerCase()
        .replace(/[^a-z0-9\s]+/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(word => word && !/^\d+$/.test(word));

    const base = normalizeSupplyId(words.slice(0, 3).join('-')) || 'supply';
    if (!existingIds.has(base)) return base;

    let suffix = 2;
    while (existingIds.has(`${base}-${suffix}`)) suffix++;
    return `${base}-${suffix}`;
}

function parseLegacySuppliesString(raw) {
    if (typeof raw !== 'string') return [];

    const parts = raw
        .split(/[;\r\n]+/)
        .map(part => sanitizeSupplyText(part))
        .filter(part => part.length > 0 && !/^none(?:\s+recorded)?\.?$/i.test(part));

    const used = new Set();
    const entries = [];
    for (const text of parts) {
        const id = deriveSupplyId(text, used);
        used.add(id);
        entries.push({ id, text });
    }
    return entries;
}

export function supplyEntries(inventory) {
    const raw = inventory?.supplies;
    if (typeof raw === 'string') {
        return parseLegacySuppliesString(raw);
    }
    if (!Array.isArray(raw)) return [];

    return raw
        .filter(entry => entry && typeof entry === 'object')
        .map(entry => ({
            id: normalizeSupplyId(entry.id),
            text: sanitizeSupplyText(entry.text)
        }))
        .filter(entry => entry.id && entry.text);
}

export function normalizeSuppliesInventory(inventory) {
    assert(
        inventory &&
        typeof inventory === 'object' &&
        !Array.isArray(inventory),
        'Supplies inventory requires an inventory object'
    );

    if (inventory.supplies == null) {
        inventory.supplies = [];
        return true;
    }

    if (typeof inventory.supplies === 'string') {
        inventory.supplies = parseLegacySuppliesString(inventory.supplies);
        return true;
    }

    assert(
        Array.isArray(inventory.supplies),
        'inventory.supplies must be an array'
    );

    const byId = new Map();
    let changed = false;

    for (const entry of inventory.supplies) {
        if (!entry || typeof entry !== 'object') {
            changed = true;
            continue;
        }
        const text = sanitizeSupplyText(entry.text);
        if (!text) {
            changed = true;
            continue;
        }
        const id =
            normalizeSupplyId(entry.id) ||
            deriveSupplyId(text, new Set(byId.keys()));

        if (id !== entry.id || text !== entry.text || byId.has(id)) {
            changed = true;
        }
        byId.set(id, { id, text });
    }

    if (changed) {
        inventory.supplies = [...byId.values()];
    }

    return changed;
}

export function cosmeticStockName(state, key, fallback, zone = state?.zone) {
    const name =
        state?.cosmeticStockNames?.[zone]?.[key];

    return typeof name === 'string' && name.trim().length > 0
        ? name
        : fallback;
}

export function gearCosmeticStockKey(owner, slot, variant) {
    return (
        `gear:${owner}:${slot}:` +
        `${variant || 'standard'}`
    );
}

export function potionCosmeticStockKey(id) {
    return `potion:${id}`;
}

export const LOOT_RARITY_INFO = {
    common:   { label: 'Common',   color: '#ffffff' },
    uncommon: { label: 'Uncommon', color: '#4ade80' },
    rare:     { label: 'Rare',     color: '#38bdf8' },
    epic:     { label: 'Epic',     color: '#c084fc' },
    legendary:{ label: 'Legendary',color: '#fbbf24' }
};

const ZONE_MATERIAL_NAMES = {
    1: 'Valley Iron',
    2: 'Fen-Bronze',
    3: 'Cold Bog-Iron',
    4: 'Karst Chitin',
    5: 'Highgate Steel'
};

export const ZONE_LOOT_MATERIALS = new Proxy({}, {
    get(_target, key) {
        const zone = zoneNumber(key);
        if (zone === null) return undefined;

        return ZONE_MATERIAL_NAMES[zone] || ZONES[zone].name;
    }
});

function lootRarityFromRoll(rollValue) {
    assert(
        Number.isInteger(rollValue) && rollValue >= 1 && rollValue <= 6,
        'rarityRoll must be 1-6'
    );

    if (rollValue <= 3) return 'common';
    if (rollValue <= 5) return 'uncommon';
    return 'rare';
}
/*
 * Shared rarity progression for equipment and Aether Matrices.
 *
 * The equipment reference belongs to the originating region.
 * Once generated, the resulting raw stat is permanent until
 * an explicit Blacksmith refit replaces it.
 */
export function lootStatFromRarity(
    rarity,
    equipmentLevel
) {
    assert(
        Number.isInteger(equipmentLevel) && equipmentLevel >= 1,
        'An equipment reference level is required'
    );

    const base = Math.floor((equipmentLevel + 3) / 2);

    if (rarity === 'common') {
        return base;
    }

    if (rarity === 'uncommon') {
        return Math.max(base + 1, Math.round(base * 1.25));
    }

    if (rarity === 'rare') {
        return Math.max(base + 3, Math.round(base * 1.45));
    }

    if (rarity === 'epic') {
        return Math.max(base + 5, Math.round(base * 1.7));
    }

    if (rarity === 'legendary') {
        return Math.max(base + 8, Math.round(base * 2));
    }

    throw new Error(`Unsupported loot rarity: ${rarity}`);
}

/*
 * ================================================================
 * AETHER MATRICES
 * ================================================================
 *
 * Matrices are universal materials, not equippable items.
 *
 * Saved stack shape:
 *
 *     { rarity: 'rare', rawStat: 5, quantity: 2 }
 *
 * The originating region determines rawStat once, at acquisition.
 * No subsequent operation recalculates it from the current region.
 *
 * These helpers do not consume campaign RNG. Reward-category rolls
 * belong to the individual treasure sources.
 */

/*
 * Resolve a supported material definition. Common is a legitimate
 * commissioning grade, but not a physical inventory material.
 */
export function matrixDefinition(rarity) {
    assert(
        typeof rarity === 'string' &&
        Object.hasOwn(AETHER_MATRIX_CATALOG, rarity),
        `Unknown Aether Matrix rarity: ${rarity}`
    );

    const definition = AETHER_MATRIX_CATALOG[rarity];

    assert(
        definition.enabled === true,
        `Aether Matrix rarity is not available: ${rarity}`
    );

    return definition;
}

function physicalMatrixDefinition(rarity) {
    const definition = matrixDefinition(rarity);

    assert(
        definition.suppliedBySmith !== true,
        'Common material is supplied by the Blacksmith'
    );

    return definition;
}

function matrixPositiveInteger(value, label) {
    assert(
        Number.isSafeInteger(value) && value >= 1,
        `${label} must be a positive safe integer`
    );

    return value;
}

/*
 * Canonical stack identity. Do not include purchase region,
 * discovery source, market value or equipment destination.
 */
export function matrixStackKey(rarity, rawStat) {
    physicalMatrixDefinition(rarity);
    matrixPositiveInteger(rawStat, 'Matrix raw stat');

    return `${rarity}:${rawStat}`;
}

/*
 * Generate a physical material from a visited region's permanent
 * equipment reference. This does not award it to inventory.
 *
 * A saved Matrix may subsequently be used in any settlement,
 * irrespective of the crew's level or current regional progression.
 */
export function createAetherMatrix(
    state,
    rarity,
    zone = state?.zone,
    quantity = 1
) {
    physicalMatrixDefinition(rarity);

    matrixPositiveInteger(zone, 'Matrix origin zone');
    matrixPositiveInteger(quantity, 'Matrix quantity');

    const region = state?.world?.zones?.[zone];

    assert(
        region?.visited === true,
        'Matrix generation requires a visited origin region'
    );

    const equipmentLevel = zoneEquipmentLevel(state, zone);

    const rawStat = lootStatFromRarity(
        rarity,
        equipmentLevel
    );

    matrixPositiveInteger(rawStat, 'Generated Matrix raw stat');

    return {
        rarity,
        rawStat,
        quantity
    };
}

/*
 * A Matrix's base reclamation value is distinct from the resale
 * value of equipment made with that Matrix.
 *
 * Achievement modifiers belong to the future transaction quote.
 * Returning a per-unit base here lets the transaction engine apply
 * additive percentage bonuses to the full sale before rounding.
 */
export function matrixBaseResaleValue(rarity, rawStat) {
    const definition = physicalMatrixDefinition(rarity);

    matrixPositiveInteger(rawStat, 'Matrix raw stat');

    const value = rawStat * definition.resalePerStat;

    return matrixPositiveInteger(
        value,
        'Matrix base resale value'
    );
}

/*
 * ================================================================
 * BLACKSMITH ECONOMICS
 * ================================================================
 *
 * Equipment resale is reclamation of an already manufactured
 * vessel. It never returns a Matrix to the crew.
 *
 * Existing equipment, off-class merchandise and Skill Tomes retain
 * their historical ordinary equipment resale formula. Aether-Net
 * merchandise valuation remains a separate market calculation.
 */

export function equipmentResaleValue(item) {
    assert(
        item &&
        typeof item === 'object' &&
        !Array.isArray(item),
        'Equipment reclamation requires an item'
    );

    const rawStat = privilegeInteger(
        item.stat ?? item.rawStat,
        'Equipment reclamation raw stat',
        1
    );

    const rate = privilegeInteger(
        BLACKSMITH_RULES.equipmentResalePerStat,
        'Equipment reclamation rate',
        1
    );

    return privilegeInteger(
        rawStat * rate,
        'Equipment reclamation value',
        1
    );
}

/*
 * Quote the aggregate value of all physical Matrices being sold
 * in one exchange.
 *
 * Apply the earned resale privilege once to the complete base
 * proceeds rather than rounding a bonus separately for every
 * individual Matrix.
 *
 * Ownership and available quantities are validated by the
 * transaction engine.
 */
export function matrixResaleQuote(
    crew,
    materials,
    privileges = null
) {
    assert(
        Array.isArray(materials),
        'Matrix reclamation requires a material list'
    );

    const benefits = privileges ?? achievementPrivileges(crew);

    const bonusPct = privilegeInteger(
        benefits.matrixResalePct,
        'Matrix resale privilege'
    );

    const lines = [];
    const seen = new Set();

    let baseProceeds = 0;

    for (const material of materials) {
        assert(
            material &&
            typeof material === 'object',
            'Invalid Matrix reclamation selection'
        );

        const key = matrixStackKey(
            material.rarity,
            material.rawStat
        );

        assert(
            !seen.has(key),
            `Duplicate Matrix reclamation selection: ${key}`
        );

        seen.add(key);

        const quantity = privilegeInteger(
            material.quantity,
            `${key} sale quantity`,
            1
        );

        const unitValue = matrixBaseResaleValue(
            material.rarity,
            material.rawStat
        );

        const value = privilegeInteger(
            unitValue * quantity,
            `${key} reclamation value`,
            1
        );

        baseProceeds = privilegeInteger(
            baseProceeds + value,
            'Combined Matrix reclamation value'
        );

        lines.push({
            key,
            rarity: material.rarity,
            rawStat: material.rawStat,
            quantity,
            unitValue,
            baseProceeds: value
        });
    }

    const proceeds = amountWithPercentageBonus(
        baseProceeds,
        bonusPct
    );

    return {
        lines,
        baseProceeds,
        bonusPct,
        bonusSilver: proceeds - baseProceeds,
        proceeds
    };
}

/*
 * Shared commission and refit pricing.
 *
 * Apply finish pricing and the combined merchant discount to
 * the original labor amount before rounding down once.
 *
 * Reclamation credit is applied AFTER discounts. It is neither
 * another percentage discount nor a silver payment.
 *
 * Existing-item reclamation is deliberately calculated from its
 * actual saved power, never from the current regional floor.
 */
export function blacksmithLaborQuote({
    crew,
    rarity,
    rawStat,
    finishId = 'standard',
    reputationPct = 0,
    privileges = null,
    existingItem = null
}) {
    const definition = matrixDefinition(rarity);
    const finish = equipmentFinishDefinition(finishId);
    const benefits = privileges ?? achievementPrivileges(crew);

    privilegeInteger(
        rawStat,
        'Blacksmith raw stat',
        1
    );

    const baseLabor = privilegeInteger(
        rawStat * definition.commissionPerStat,
        'Blacksmith base labor',
        1
    );

    const discountPct = blacksmithDiscountPct(
        crew,
        reputationPct,
        benefits
    );

    const finishProduct = privilegeInteger(
        baseLabor * finish.pricePct,
        'Blacksmith finish labor',
        1
    );

    const discountedProduct = privilegeInteger(
        finishProduct * (100 - discountPct),
        'Discounted Blacksmith labor',
        1
    );

    const minimumLabor = privilegeInteger(
        BLACKSMITH_RULES.minimumLaborSilver,
        'Minimum Blacksmith labor',
        1
    );

    const priceBeforeDiscount = Math.max(
        minimumLabor,
        Math.floor(finishProduct / 100)
    );

    const commissionCost = Math.max(
        minimumLabor,
        Math.floor(discountedProduct / 10000)
    );

    const isRefit = existingItem !== null;

    const reclamationValue = isRefit
        ? equipmentResaleValue(existingItem)
        : 0;

    const minimumRefitPct = privilegeInteger(
        BLACKSMITH_RULES.minimumRefitLaborPct,
        'Minimum refit labor percentage',
        1
    );

    assert(
        minimumRefitPct <= 100,
        'Minimum refit labor cannot exceed 100%'
    );

    const minimumRefitCost = isRefit
        ? Math.max(
            minimumLabor,
            Math.ceil(
                privilegeInteger(
                    commissionCost * minimumRefitPct,
                    'Minimum refit labor calculation',
                    1
                ) / 100
            )
        )
        : 0;

    const cost = isRefit
        ? Math.max(
            minimumRefitCost,
            commissionCost - reclamationValue
        )
        : commissionCost;

    const creditApplied = commissionCost - cost;

    /*
     * A commissioned item must never be more valuable as scrap
     * than the labor paid to manufacture it, even when material
     * is supplied locally and discounts reach their allowed cap.
     */
    const resultingResaleValue = equipmentResaleValue({
        rawStat
    });

    assert(
        commissionCost > resultingResaleValue,
        'Blacksmith pricing would permit profitable manufacture and resale'
    );

    return {
        service: isRefit ? 'refit' : 'commission',
        rarity,
        rawStat,

        baseLabor,
        finishId: finish.id,
        finishPct: finish.pricePct,
        priceBeforeDiscount,
        finishSurcharge: priceBeforeDiscount - baseLabor,

        reputationPct,
        achievementDiscountPct: benefits.commissionDiscountPct,
        discountPct,
        discountSilver: priceBeforeDiscount - commissionCost,

        commissionCost,
        reclamationValue,
        creditApplied,
        unusedCredit: reclamationValue - creditApplied,
        minimumRefitCost,

        resultingResaleValue,
        cost
    };
}

/*
 * Shared presentation for inventory, reward cards and Blacksmith
 * quotations. Quantity is optional so an individual material can
 * be described without implying a stack.
 */
export function matrixDisplayName(matrix, includeQuantity = false) {
    assert(
        matrix && typeof matrix === 'object',
        'Matrix display requires a material'
    );

    physicalMatrixDefinition(matrix.rarity);
    matrixPositiveInteger(matrix.rawStat, 'Matrix raw stat');

    const rarityInfo = LOOT_RARITY_INFO[matrix.rarity];

    assert(
        rarityInfo,
        `Missing rarity presentation: ${matrix.rarity}`
    );

    const label =
        `Aether Matrix · ${rarityInfo.label} · S${matrix.rawStat}`;

    if (!includeQuantity) {
        return label;
    }

    const quantity = matrixPositiveInteger(
        matrix.quantity,
        'Matrix quantity'
    );

    return `${label} ×${quantity}`;
}

/*
 * Read-only inventory lookup. Never initialize or mutate inventory
 * merely because a UI preview requests the quantity available.
 */
export function matrixQuantity(inventory, rarity, rawStat) {
    matrixStackKey(rarity, rawStat);

    const stacks = inventory?.matrices ?? [];

    assert(
        Array.isArray(stacks),
        'inventory.matrices must be an array'
    );

    const stack = stacks.find(entry =>
        entry.rarity === rarity &&
        entry.rawStat === rawStat
    );

    if (!stack) {
        return 0;
    }

    return matrixPositiveInteger(
        stack.quantity,
        'Matrix quantity'
    );
}

/*
 * Idempotent inventory initialization and validation.
 *
 * Earlier campaigns have no Matrix collection. Initialize it empty.
 * Equivalent stacks are consolidated without discarding materials.
 * Malformed or unsupported records are rejected rather than silently
 * deleted, converted to silver or upgraded to a modern material.
 *
 * Returns true only if a saved-state change is necessary.
 */
export function normalizeMatrixInventory(inventory) {
    assert(
        inventory &&
        typeof inventory === 'object' &&
        !Array.isArray(inventory),
        'Matrix inventory requires an inventory object'
    );

    if (inventory.matrices == null) {
        inventory.matrices = [];
        return true;
    }

    assert(
        Array.isArray(inventory.matrices),
        'inventory.matrices must be an array'
    );

    const combined = new Map();
    let changed = false;

    for (const entry of inventory.matrices) {
        assert(
            entry &&
            typeof entry === 'object' &&
            !Array.isArray(entry),
            'Invalid Aether Matrix stack'
        );

        const key = matrixStackKey(
            entry.rarity,
            entry.rawStat
        );

        const quantity = matrixPositiveInteger(
            entry.quantity,
            `${key} quantity`
        );

        const existing = combined.get(key);

        if (existing) {
            existing.quantity = matrixPositiveInteger(
                existing.quantity + quantity,
                `${key} combined quantity`
            );

            changed = true;
        } else {
            combined.set(key, {
                rarity: entry.rarity,
                rawStat: entry.rawStat,
                quantity
            });
        }
    }

    if (changed) {
        inventory.matrices = [...combined.values()];
    }

    return changed;
}

/*
 * Award an already-established material to inventory.
 *
 * Return a detached receipt representing only this award, not the
 * mutable inventory stack. Later consumption must not rewrite an
 * earlier victory receipt or treasure discovery.
 */
export function addAetherMatrix(inventory, matrix) {
    assert(
        matrix &&
        typeof matrix === 'object' &&
        !Array.isArray(matrix),
        'Adding a Matrix requires a material record'
    );

    const { rarity, rawStat } = matrix;

    matrixStackKey(rarity, rawStat);

    const quantity = matrixPositiveInteger(
        matrix.quantity ?? 1,
        'Matrix award quantity'
    );

    normalizeMatrixInventory(inventory);

    const existing = inventory.matrices.find(entry =>
        entry.rarity === rarity &&
        entry.rawStat === rawStat
    );

    if (existing) {
        existing.quantity = matrixPositiveInteger(
            existing.quantity + quantity,
            'Combined Matrix quantity'
        );
    } else {
        inventory.matrices.push({
            rarity,
            rawStat,
            quantity
        });
    }

    return {
        rarity,
        rawStat,
        quantity
    };
}

/*
 * Consume an exact material stack for a commission, refit or sale.
 *
 * Never substitute a stronger Matrix, another rarity or the current
 * region's equipment reference when the selected material is absent.
 * A refit destroys the previous material; this helper never refunds it.
 *
 * Call only inside a detached transaction state.
 */
export function consumeAetherMatrix(
    inventory,
    rarity,
    rawStat,
    quantity = 1
) {
    matrixStackKey(rarity, rawStat);
    matrixPositiveInteger(quantity, 'Matrix consumption quantity');

    normalizeMatrixInventory(inventory);

    const index = inventory.matrices.findIndex(entry =>
        entry.rarity === rarity &&
        entry.rawStat === rawStat
    );

    const stack = inventory.matrices[index];

    assert(
        stack && stack.quantity >= quantity,
        `Not enough ${matrixDisplayName({ rarity, rawStat })}`
    );

    stack.quantity -= quantity;

    if (stack.quantity === 0) {
        inventory.matrices.splice(index, 1);
    }

    return {
        rarity,
        rawStat,
        quantity
    };
}

/*
 * ================================================================
 * BLACKSMITH MANUFACTURING
 * ================================================================
 *
 * Resolve the intended mechanical result without creating an
 * owned item, consuming material, allocating an equipment ID,
 * spending silver or advancing RNG.
 *
 * Common material is always supplied at the current settlement's
 * equipment reference. Physical Matrices retain their saved raw
 * power irrespective of the current region.
 *
 * A Keystone expresses one of the wearer's own abilities. Its
 * accessory allocation is fixed and independent of that ability.
 */

export function blacksmithMaterialQuote(
    state,
    material
) {
    assert(
        state?.inventory &&
        state?.world?.zones?.[state.zone]?.visited === true,
        'Blacksmith material selection requires a visited region'
    );

    assert(
        material &&
        typeof material === 'object' &&
        !Array.isArray(material),
        'Select a Blacksmith material'
    );

    const definition = matrixDefinition(material.rarity);

    if (definition.suppliedBySmith === true) {
        const rawStat = lootStatFromRarity(
            definition.id,
            zoneEquipmentLevel(state, state.zone)
        );

        if (material.rawStat != null) {
            assert(
                material.rawStat === rawStat,
                'Common material no longer matches the local equipment floor'
            );
        }

        return {
            rarity: definition.id,
            rawStat,
            suppliedBySmith: true,
            supportsKeystone: definition.supportsKeystone,
            stackKey: null,
            quantityOwned: null,
            quantityRequired: 0,
            available: true
        };
    }

    const rawStat = privilegeInteger(
        material.rawStat,
        'Selected Matrix raw stat',
        1
    );

    const quantityOwned = matrixQuantity(
        state.inventory,
        definition.id,
        rawStat
    );

    return {
        rarity: definition.id,
        rawStat,
        suppliedBySmith: false,
        supportsKeystone: definition.supportsKeystone,

        stackKey: matrixStackKey(
            definition.id,
            rawStat
        ),

        quantityOwned,
        quantityRequired: 1,
        available: quantityOwned >= 1
    };
}

export function blacksmithMaterialOptions(state) {
    const common = blacksmithMaterialQuote(
        state,
        { rarity: 'common' }
    );

    const physical = (state.inventory?.matrices || [])
        .map(material =>
            blacksmithMaterialQuote(state, material)
        )
        .sort((first, second) =>
            matrixDefinition(first.rarity).rank -
            matrixDefinition(second.rarity).rank ||
            first.rawStat - second.rawStat
        );

    return [common, ...physical];
}

/*
 * Return a detached, complete mechanical preview.
 *
 * Existing ordinary equipment may retain old-style allocations.
 * A genuine refit replaces those with the modern selected finish
 * while leaving the original appearance and history intact.
 */
export function blacksmithEquipmentQuote(
    state,
    {
        owner,
        slot,
        material,
        finishId = 'standard',
        abilityId = null,
        existingItem = null
    },
    {
        reputationPct = 0,
        privileges = null
    } = {}
) {
    assert(
        state?.crew?.gear &&
        state?.inventory,
        'Blacksmith quotation requires crew and inventory'
    );

    assert(
        owner === 'tansy' || owner === 'qtik',
        'Select a valid equipment recipient'
    );

    const slots = owner === 'tansy'
        ? TANSY_SLOTS
        : QTIK_SLOTS;

    assert(
        slots.includes(slot),
        `Invalid Blacksmith slot: ${owner}.${slot}`
    );

    const isRefit = existingItem !== null;

    if (isRefit) {
        assert(
            isCrewEquipment(existingItem),
            'Only owned crew equipment can be refitted'
        );

        assert(
            existingItem.owner === owner &&
            existingItem.slot === slot,
            'Refitting cannot change equipment ownership or slot'
        );

        validateEquipmentIdentity(existingItem);
    }

    const selectedMaterial = blacksmithMaterialQuote(
        state,
        material
    );

    const isKeystone =
        (owner === 'tansy' && slot === 'neck') ||
        (owner === 'qtik' && slot === 'amulet');

    let trinket = null;

    if (isKeystone) {
        assert(
            selectedMaterial.supportsKeystone === true,
            'Keystone Trinkets require an Uncommon or better Aether Matrix'
        );

        const selectedAbility = isRefit
            ? existingItem.trinket?.id
            : abilityId;

        assert(
            typeof selectedAbility === 'string' &&
            selectedAbility.length > 0,
            'Select a Keystone ability'
        );

        if (isRefit && abilityId !== null) {
            assert(
                abilityId === selectedAbility,
                'Refitting cannot change a Keystone ability'
            );
        }

        const definition = KEYSTONE_TRINKETS[owner].find(
            entry => entry.id === selectedAbility
        );

        assert(
            definition,
            'The selected Keystone ability is unavailable for this recipient'
        );

        trinket = clone(definition);
    } else {
        assert(
            abilityId === null &&
            !existingItem?.trinket?.id,
            'Ordinary equipment cannot receive a Keystone ability'
        );
    }

    const benefits =
        privileges ?? achievementPrivileges(state.crew);

    const finish = resolveEquipmentFinish(
        state.crew,
        owner,
        slot,
        selectedMaterial.rawStat,
        finishId,
        benefits
    );

    const allocation = clone(finish.allocation);

    const bonus = lootBonus(
        owner,
        slot,
        null,
        selectedMaterial.rawStat,
        finish.qualityRoll
    );

    assert(
        sameGearAllocation(allocation, bonus.allocation),
        'Blacksmith allocation does not match its equipment bonus'
    );

    const rarityInfo =
        LOOT_RARITY_INFO[selectedMaterial.rarity];

    assert(
        rarityInfo,
        'Blacksmith material has no rarity presentation'
    );

    const pricing = blacksmithLaborQuote({
        crew: state.crew,
        rarity: selectedMaterial.rarity,
        rawStat: selectedMaterial.rawStat,
        finishId: finish.id,
        reputationPct,
        privileges: benefits,
        existingItem
    });

    const wornItem =
        state.crew.gear[owner]?.[slot] || null;

    const comparisonItem = isRefit
        ? existingItem
        : wornItem;

    const previousAllocation =
        comparisonItem &&
        Number(
            comparisonItem.stat ??
            comparisonItem.rawStat ??
            0
        ) > 0
            ? gearBonus(owner, slot, comparisonItem)
            : emptyGearBonus();

    const allocationChange = Object.fromEntries(
        ['atk', 'def', 'hp', 'luk'].map(key => [
            key,
            allocation[key] - previousAllocation[key]
        ])
    );

    const unchanged = Boolean(
        isRefit &&
        String(existingItem.rarity || 'common')
            .toLowerCase() === selectedMaterial.rarity &&
        Number(
            existingItem.stat ?? existingItem.rawStat
        ) === selectedMaterial.rawStat &&
        sameGearAllocation(
            previousAllocation,
            allocation
        )
    );

    return {
        service: isRefit ? 'refit' : 'commission',

        owner,
        slot,
        isKeystone,
        trinket,

        rarity: rarityInfo.label,
        rarityId: selectedMaterial.rarity,
        rarityColor: rarityInfo.color,

        rawStat: selectedMaterial.rawStat,
        material: selectedMaterial,

        finishId: finish.id,
        finishLabel: finish.label,
        qualityRoll: finish.qualityRoll,

        allocation,
        bonus,
        previousAllocation,
        allocationChange,

        pricing,
        sellValue: pricing.resultingResaleValue,

        unchanged,
        materialAvailable: selectedMaterial.available
    };
}

export function lootBonus(
    owner,
    slot,
    variant,
    stat,
    qualityRoll = 2
) {

    /*
     * `variant` remains accepted so callers and saved records stay
     * structurally compatible. All crew gear slots resolve their
     * hybrid allocation and finish from the slot profile.
     */
    const allocation = gearAllocation(owner, slot, stat, qualityRoll);

    return {
        crewAtk: allocation.atk,
        tansyMaxHp: owner === 'tansy' ? allocation.hp : 0,
        qtikMaxHp: owner === 'qtik' ? allocation.hp : 0,
        frontlineDef: allocation.def,
        crewLuk: allocation.luk,
        allocation
    };
}

/*
 * ================================================================
 * UNIFIED TREASURE GENERATION
 * ================================================================
 *
 * A treasure source rolls a reward CATEGORY first, then this
 * generator constructs the matching reward. Crew-wearable equipment
 * is deliberately unsupported here; that acquisition path belongs
 * to the Blacksmith.
 *
 * The generator applies its result to the supplied state immediately
 * and returns a receipt describing the grant. Callers own replay
 * locking, encounter reward metadata, receipts and narration.
 *
 * Achievement percentage-point bonuses redistribute an existing
 * table through its declared donors and recipients. They never add
 * extra treasure rolls or push a table beyond 100%.
 */

const TREASURE_SUPPORTED_CATEGORIES = new Set([
    'nothing',
    'silver',
    'curio_common',
    'curio_rare',
    'consumable',
    'matrix_uncommon',
    'matrix_rare',
    'matrix_epic',
    'off_class',
    'skill_tome'
]);

const TREASURE_MERCHANDISE_CATEGORIES = new Set([
    'off_class',
    'skill_tome'
]);

const TREASURE_MATRIX_RARITIES = {
    matrix_uncommon: 'uncommon',
    matrix_rare: 'rare',
    matrix_epic: 'epic'
};

const TREASURE_MERCHANDISE_RARITY_PROFILES = new Set([
    'wild',
    'elite'
]);

function treasureValueRoll(params, label) {
    assert(
        params &&
        Number.isInteger(params.dice) && params.dice >= 1 &&
        Number.isInteger(params.base) && params.base >= 0,
        `${label} requires integer dice and base value rolls`
    );

    return params;
}

/*
 * Resolve and validate a treasure table. Tables are static data, so
 * this revalidation is cheap and keeps malformed catalog entries from
 * silently distorting reward distribution.
 */
export function treasureTableDefinition(source) {
    assert(
        typeof source === 'string' &&
        Object.hasOwn(TREASURE_TABLES, source),
        `Unknown treasure source: ${source}`
    );

    const table = TREASURE_TABLES[source];

    assert(
        table.id === source &&
        typeof table.label === 'string' &&
        Array.isArray(table.entries) &&
        table.entries.length > 0,
        `Invalid treasure table: ${source}`
    );

    const seen = new Set();
    let total = 0;

    for (const entry of table.entries) {
        assert(
            entry &&
            TREASURE_SUPPORTED_CATEGORIES.has(entry.category) &&
            !seen.has(entry.category),
            `Invalid or duplicate treasure category in ${source}: ` +
            `${entry?.category}`
        );

        seen.add(entry.category);
        int(entry.weight, `${source}.${entry.category} treasure weight`, 1);
        total += entry.weight;

        if (TREASURE_MERCHANDISE_CATEGORIES.has(entry.category)) {
            assert(
                TREASURE_MERCHANDISE_RARITY_PROFILES.has(
                    table.merchandiseRarity
                ),
                `${source} merchandise requires a supported rarity profile`
            );
        }

        if (entry.category === 'silver') {
            treasureValueRoll(entry.silver, `${source} silver`);
        }

        if (
            entry.category === 'curio_common' ||
            entry.category === 'curio_rare'
        ) {
            treasureValueRoll(
                entry.value,
                `${source} ${entry.category}`
            );
        }
    }

    assert(
        total === 100,
        `${source} treasure weights must total 100 (found ${total})`
    );

    if (table.matrixBonus) {
        const { donors, recipients } = table.matrixBonus;

        assert(
            Array.isArray(donors) && donors.length > 0 &&
            Array.isArray(recipients) && recipients.length > 0,
            `${source} Matrix bonus needs donors and recipients`
        );

        for (const id of donors) {
            assert(
                seen.has(id) &&
                !TREASURE_MATRIX_RARITIES[id] &&
                id !== 'nothing' &&
                id !== 'skill_tome',
                `Invalid Matrix bonus donor in ${source}: ${id}`
            );
        }

        for (const id of recipients) {
            assert(
                seen.has(id) && TREASURE_MATRIX_RARITIES[id],
                `Invalid Matrix bonus recipient in ${source}: ${id}`
            );
        }

        assert(
            !donors.some(id => recipients.includes(id)),
            `${source} Matrix bonus donors and recipients overlap`
        );
    }

    return table;
}

/*
 * Redistribute percentage points from donor categories to Matrix
 * categories without changing the table's 100% total.
 */
function treasureEntriesWithMatrixBonus(table, matrixBonusPoints) {
    const entries = table.entries.map(entry => ({ ...entry }));

    if (matrixBonusPoints === 0) {
        return entries;
    }

    const config = table.matrixBonus;

    assert(
        config,
        `${table.label} treasure does not accept Matrix chance bonuses`
    );

    for (let point = 0; point < matrixBonusPoints; point++) {
        const donor = config.donors
            .map(id => entries.find(entry => entry.category === id))
            .find(entry => entry.weight > 0);

        assert(
            donor,
            `${table.label} treasure has no remaining ` +
            `Matrix bonus donor weight`
        );

        donor.weight -= 1;

        const recipientId =
            config.recipients[point % config.recipients.length];

        entries.find(
            entry => entry.category === recipientId
        ).weight += 1;
    }

    return entries;
}

/*
 * Construct off-class merchandise or a Skill Tome using the source's
 * merchandise rarity profile. The item shape matches historical
 * drops so Aether-Net listing, valuation and tome identity remain
 * compatible. Tome cosmetic identity derives from worldHash without
 * consuming additional RNG.
 */
function grantTreasureMerchandise(
    state,
    table,
    zone,
    sourceId,
    tome
) {
    const pool = OFF_CLASS_LOOT.filter(entry =>
        tome
            ? entry.slot === 'skill_tome'
            : entry.slot !== 'skill_tome'
    );

    assert(pool.length > 0, 'Treasure merchandise pool is empty');

    const loot = pool[roll(state, pool.length) - 1];
    const qualityRoll = roll(state, 4);

    const rarity = table.merchandiseRarity === 'elite'
        ? (roll(state, 10) <= 3 ? 'rare' : 'uncommon')
        : lootRarityFromRoll(roll(state, 6));

    const rarityInfo = LOOT_RARITY_INFO[rarity];
    const rawStat = lootStatFromRarity(
        rarity,
        zoneEquipmentLevel(state, zone)
    );

    const item = {
        name: `${ZONE_LOOT_MATERIALS[zone]} ${loot.restriction}`,
        source: table.id,
        slot: loot.slot,
        owner: null,
        variant: null,
        rarity: rarityInfo.label,
        rarityColor: rarityInfo.color,
        rawStat,
        qualityRoll,
        bound: false,
        sellValue: rawStat * 2,
        bonus: null,
        classRestricted: true,
        tradeStreamEligible: true,
        restriction: loot.restriction,
        acquiredFrom: table.id,
        acquiredAtSource: sourceId
    };

    if (tome) {
        const seed = [
            state.world?.seed || 0,
            state.rngState || 0,
            zone,
            table.id,
            qualityRoll
        ].join(':');

        const categories = Object.keys(SKILL_TOME_CATALOG);
        const categoryId = categories[
            worldHash(`${seed}:tome-category`) % categories.length
        ];
        const category = SKILL_TOME_CATALOG[categoryId];
        const skill = category.skills[
            worldHash(`${seed}:tome-skill`) % category.skills.length
        ];
        const proficiency = SKILL_TOME_PROFICIENCIES[rarity];

        item.tome = {
            categoryId,
            category: category.label,
            skill,
            proficiency
        };
        item.name = `${skill} · ${proficiency} Skill Tome`;
        item.restriction = `${category.label} Skill Tome`;
        item.tradeStat = 10;
    }

    state.inventory.bagReserves.push(item);

    return item;
}

/*
 * Roll and apply exactly one treasure reward.
 *
 * The caller supplies a stable sourceId (encounter, foe, chest, step
 * or lead) so curios keep unique identities and replay protection has
 * a reliable key, plus any earned Matrix bonus percentage points.
 *
 * The zone should be the reward's originating region; it defaults to
 * the active encounter's zone, then the crew's current zone.
 */
export function rollTreasureFromState(
    state,
    source,
    {
        zone = null,
        sourceId,
        matrixBonusPoints = 0
    } = {}
) {
    assert(
        state && typeof state === 'object',
        'Treasure generation requires saved state'
    );

    assert(
        typeof sourceId === 'string' && sourceId.length > 0,
        'Treasure generation requires a stable source ID'
    );

    int(matrixBonusPoints, 'Treasure Matrix bonus', 0);

    const table = treasureTableDefinition(source);

    const targetZone = zone ?? state.encounter?.zone ?? state.zone;
    assert(ZONES[targetZone], `Unknown treasure zone: ${targetZone}`);

    state.inventory ||= {};
    state.inventory.consumables ||= [];
    state.inventory.bagReserves ||= [];
    state.inventory.curios ||= [];

    const entries = treasureEntriesWithMatrixBonus(
        table,
        matrixBonusPoints
    );

    const rollValue = roll(state, 100);

    let cursor = 0;
    let selected = null;

    for (const entry of entries) {
        cursor += entry.weight;

        if (rollValue <= cursor) {
            selected = entry;
            break;
        }
    }

    assert(
        selected,
        `${table.label} treasure roll matched no category`
    );

    const receipt = {
        source,
        sourceId,
        zone: targetZone,
        roll: rollValue,
        category: selected.category
    };

    switch (selected.category) {
        case 'nothing':
            break;

        case 'silver': {
            const silver =
                (roll(state, selected.silver.dice) +
                    selected.silver.base) *
                zoneEconomicTier(state, targetZone);

            state.crew.purse =
                int(state.crew.purse, 'crew purse') + silver;

            receipt.silver = silver;
            break;
        }

        case 'curio_common':
        case 'curio_rare': {
            const rare = selected.category === 'curio_rare';

            const curio = {
                id: `curio-${sourceId}`,
                name: rare
                    ? 'Unidentified Rare Curio'
                    : 'Unidentified Curio',
                rarity: rare ? 'Rare' : 'Common',
                zone: targetZone,
                value:
                    (roll(state, selected.value.dice) +
                        selected.value.base) *
                    zoneEconomicTier(state, targetZone),
                sourceId
            };

            assert(
                !state.inventory.curios.some(
                    entry => entry.id === curio.id
                ),
                `Treasure source already granted a curio: ${sourceId}`
            );

            state.inventory.curios.push(curio);
            receipt.curio = curio;
            break;
        }

        case 'consumable': {
            const stock = herbalistStock(targetZone);
            const picked = stock[roll(state, stock.length) - 1];

            let entry = state.inventory.consumables.find(
                item => item.id === picked.id
            );

            if (!entry) {
                entry = {
                    id: picked.id,
                    name: cosmeticStockName(
                        state,
                        potionCosmeticStockKey(picked.id),
                        picked.name,
                        targetZone
                    ),
                    type: picked.type,
                    quantity: 0,
                    recipient: null
                };
                state.inventory.consumables.push(entry);
            }

            entry.quantity += 1;

            receipt.consumable = {
                id: picked.id,
                name: entry.name || picked.name,
                type: picked.type,
                heal: picked.heal || 0
            };
            break;
        }

        case 'matrix_uncommon':
        case 'matrix_rare':
        case 'matrix_epic': {
            receipt.matrix = addAetherMatrix(
                state.inventory,
                createAetherMatrix(
                    state,
                    TREASURE_MATRIX_RARITIES[selected.category],
                    targetZone
                )
            );
            break;
        }

        case 'off_class':
        case 'skill_tome': {
            receipt.item = grantTreasureMerchandise(
                state,
                table,
                targetZone,
                sourceId,
                selected.category === 'skill_tome'
            );
            break;
        }

        default:
            throw new Error(
                `Unsupported treasure category: ${selected.category}`
            );
    }

    return receipt;
}

export function combatFoeLabel(foe, index) {
    const roleNames = {
        brute: 'Brute',
        archer: 'Skirmisher',
        mender: 'Mender',
        hexer: 'Hexer',
        buffer: 'Buffer',
        elite: 'Elite',
        boss: 'Boss'
    };

    const role = roleNames[foe.role] || foe.role;
    return foe.identity
        ? `${foe.identity} (${role})`
        : `${role} ${index + 1}`;
}

export function narrativeFoeLabel(_foe, index) {
    return `Opponent ${index + 1}`;
}

/*
 * ================================================================
 * CHRONICLES, FAMILIARITY, CAST ANCHORS & ON-DEMAND RECALL
 * ================================================================
 *
 * Pure helpers only — never call roll() or advance campaign RNG.
 */

export function sanitizeChronicleText(
    raw,
    maxLen = CHRONICLE_CONFIG.maxBeatTextLength
) {
    return String(raw ?? '')
        .replace(/[\r\n]+/g, ' ')
        .replace(/[<>]/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim()
        .slice(0, maxLen);
}

export function sanitizeCastLook(raw) {
    return sanitizeChronicleText(raw, CHRONICLE_CONFIG.maxLookLength);
}

export function normalizeChronicleId(raw) {
    return String(raw ?? '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48);
}

export function normalizeChronicleTags(rawTags) {
    const parts = Array.isArray(rawTags)
        ? rawTags
        : typeof rawTags === 'string'
            ? rawTags.split(/[,;|]+/)
            : [];

    const seen = new Set();
    const cleaned = [];

    for (const part of parts) {
        const tag = sanitizeChronicleText(
            part,
            CHRONICLE_CONFIG.maxTagLength
        ).toLowerCase();

        if (tag.length < 2 || seen.has(tag)) continue;
        seen.add(tag);
        cleaned.push(tag);
        if (cleaned.length >= CHRONICLE_CONFIG.maxTagCount) break;
    }

    return cleaned;
}

export function hasCastMerchantRole(settlement, roleCategory) {
    const keywords = CHRONICLE_CONFIG.merchantRoleKeywords?.[roleCategory];
    if (!settlement?.cast || !Array.isArray(keywords) || keywords.length === 0) {
        return false;
    }

    for (const entry of Object.values(settlement.cast)) {
        const role = String(entry?.role || '').toLowerCase();
        if (!role) continue;
        if (keywords.some(keyword => role.includes(keyword))) {
            return true;
        }
    }

    return false;
}

export function physicalOriginZone(state, zone = state?.zone) {
    const z = Number(zone || 1);
    const record = state?.world?.zones?.[z];
    return Number(record?.originRegionZone || record?.number || z);
}

export function physicalRegionZones(state, targetZone = state?.zone) {
    const origin = physicalOriginZone(state, targetZone);
    const matched = Object.values(state?.world?.zones || {})
        .filter(rec =>
            rec &&
            Number.isInteger(rec.number) &&
            rec.visited === true &&
            (rec.originRegionZone || rec.number) === origin
        )
        .map(rec => rec.number)
        .sort((a, b) => a - b);

    if (matched.length === 0 && Number.isInteger(Number(targetZone))) {
        return [Number(targetZone)];
    }
    return matched;
}

export function allPhysicalRegions(state) {
    const currentOrigin = physicalOriginZone(state, state?.zone);
    const byOrigin = new Map();

    const visited = Object.values(state?.world?.zones || {})
        .filter(rec => rec && Number.isInteger(rec.number) && rec.visited === true)
        .sort((a, b) => a.number - b.number);

    for (const rec of visited) {
        const origin = Number(rec.originRegionZone || rec.number);
        let group = byOrigin.get(origin);
        if (!group) {
            group = { originZone: origin, zones: [] };
            byOrigin.set(origin, group);
        }
        group.zones.push(rec.number);
    }

    return [...byOrigin.values()].map(group => {
        const latestZone = group.zones.at(-1);
        const latestRecord = state.world.zones[latestZone];
        const latestSettlement =
            state.world.settlements?.[latestRecord?.primarySettlementId] || null;

        return {
            originZone: group.originZone,
            zones: group.zones,
            latestZone,
            isCurrent: group.originZone === currentOrigin,
            enRoute: latestRecord?.regionMap?.enRoute === true,
            regionName: zoneDisplayName(state, latestZone),
            nameEstablished: latestRecord?.nameSource === 'established',
            settlementId: latestSettlement?.id || null,
            canonicalSettlementId:
                latestSettlement?.canonicalSettlementId ||
                latestSettlement?.id ||
                null,
            settlementName: latestSettlement?.label || 'Uncharted settlement',
            settlementNameEstablished: latestSettlement?.nameEstablished === true,
            reputationKey: latestSettlement?.reputationKey || null,
            geography: latestRecord?.geography?.description || null,
            flavorLabel: latestRecord?.flavor?.label || null
        };
    });
}

/*
 * Idempotent Chronicles structural initializer.
 * Also folds any pre-existing `zoneRecord.spineLogs` into
 * `state.chronicles.regions[zone].beats` so regional history has one
 * canonical home without losing active-campaign continuity.
 */
export function normalizeChroniclesState(state) {
    assert(
        state && typeof state === 'object' && !Array.isArray(state),
        'Chronicles normalization requires saved state'
    );

    let changed = false;

    if (
        !state.chronicles ||
        typeof state.chronicles !== 'object' ||
        Array.isArray(state.chronicles)
    ) {
        state.chronicles = {
            version: CHRONICLE_CONFIG.version,
            enduring: [],
            regions: {},
            lastReviewTurnPosition: 0,
            pendingDepartureZones: [],
            manualReviewRequested: false,
            lastRecalled: {}
        };
        changed = true;
    }

    const chron = state.chronicles;

    if (chron.version !== CHRONICLE_CONFIG.version) {
        chron.version = CHRONICLE_CONFIG.version;
        changed = true;
    }
    if (!Array.isArray(chron.enduring)) {
        chron.enduring = [];
        changed = true;
    }
    if (
        !chron.regions ||
        typeof chron.regions !== 'object' ||
        Array.isArray(chron.regions)
    ) {
        chron.regions = {};
        changed = true;
    }
    if (
        !Number.isInteger(chron.lastReviewTurnPosition) ||
        chron.lastReviewTurnPosition < 0
    ) {
        chron.lastReviewTurnPosition = 0;
        changed = true;
    }
    if (!Array.isArray(chron.pendingDepartureZones)) {
        chron.pendingDepartureZones = [];
        changed = true;
    }
    if (typeof chron.manualReviewRequested !== 'boolean') {
        chron.manualReviewRequested = false;
        changed = true;
    }
    if (
        !chron.lastRecalled ||
        typeof chron.lastRecalled !== 'object' ||
        Array.isArray(chron.lastRecalled)
    ) {
        chron.lastRecalled = {};
        changed = true;
    }

    // One-time non-destructive migration of legacy per-zone spineLogs.
    for (const [zoneKey, zoneRec] of Object.entries(state.world?.zones || {})) {
        const zNum = zoneNumber(zoneKey);
        if (zNum === null) continue;
        if (!Array.isArray(zoneRec?.spineLogs) || zoneRec.spineLogs.length === 0) {
            continue;
        }

        chron.regions[zNum] ||= { beats: [] };
        if (!Array.isArray(chron.regions[zNum].beats)) {
            chron.regions[zNum].beats = [];
        }
        const beats = chron.regions[zNum].beats;

        for (const entry of zoneRec.spineLogs) {
            const text = sanitizeChronicleText(entry?.text);
            if (!text) continue;

            const beatId =
                `spine-z${zNum}-${worldHash(String(entry.id || text)).toString(36)}`;
            const duplicate = beats.some(
                b =>
                    b.id === beatId ||
                    String(b.text || '').toLowerCase() === text.toLowerCase()
            );

            if (!duplicate && beats.length < CHRONICLE_CONFIG.maxBeatsPerRegion) {
                beats.push({
                    id: beatId,
                    text,
                    tags: [],
                    turnPosition: Number.isInteger(entry?.replySlot)
                        ? entry.replySlot
                        : 0,
                    source: 'gm'
                });
            }
        }

        delete zoneRec.spineLogs;
        changed = true;
    }

    return changed;
}

/*
 * Pure qualitative capability milestones derived directly from saved
 * state. Byte-stable across ordinary turns so prompt-prefix caching
 * stays intact; returns an empty array on turn 1 of a fresh campaign.
 */
export function deriveCrewFamiliarity(state) {
    if (!state?.crew) return [];

    const crew = state.crew;
    const stats = state.stats || {};
    const inventory = state.inventory || {};
    const zones = Object.values(state.world?.zones || {});
    const visited = zones.filter(
        z => z?.visited === true && z.regionMap?.enRoute !== true
    );
    const distinctPhysical = new Set(
        visited.map(z => Number(z.originRegionZone || z.number))
    ).size;

    const allOwnedGear = [
        ...Object.values(crew.gear?.tansy || {}),
        ...Object.values(crew.gear?.qtik || {}),
        ...(inventory.bagReserves || [])
    ].filter(isCrewEquipment);

    const allInstances = Object.values(state.instances || {});
    const completedQuests = state.quests?.completed || [];
    const items = [];

    if (completedQuests.length >= 1) {
        items.push('System contracts & settlement reputation');
    }
    if ((crew.achievements?.length || 0) >= 1) {
        items.push('System achievements & permanent privileges');
    }
    if (
        (stats.commissionSettlementIds?.length || 0) >= 1 ||
        allOwnedGear.some(item => item.acquiredFrom === 'blacksmith')
    ) {
        items.push('Blacksmith equipment commissioning');
    }
    if (
        Number(stats.refits || 0) >= 1 ||
        allOwnedGear.some(item => Number(item.refitCount || 0) >= 1)
    ) {
        items.push('equipment refitting');
    }
    if (
        (inventory.matrices?.length || 0) >= 1 ||
        allOwnedGear.some(item =>
            ['uncommon', 'rare', 'epic', 'legendary'].includes(
                String(item.rarity || '').toLowerCase()
            )
        )
    ) {
        items.push('Aether Matrices');
    }
    if (
        (stats.equippedTrinketIds?.length || 0) >= 1 ||
        Boolean(equippedTrinket(crew, 'tansy')) ||
        Boolean(equippedTrinket(crew, 'qtik'))
    ) {
        items.push('Keystone Trinkets');
    }
    if (
        (inventory.tradeHistory?.length || 0) >= 1 ||
        (inventory.activeTradeListings?.length || 0) >= 1 ||
        Number(stats.tradeSilver || 0) > 0
    ) {
        items.push('Aether-Net Trade-Stream');
    }
    if (
        (crew.shadows?.deck?.length || 0) >= 1 ||
        (crew.shadows?.active?.length || 0) >= 1
    ) {
        items.push('Tansy’s Shadow Deck & imprint binding');
    }
    if (
        (stats.enteredInstanceIds?.length || 0) >= 1 ||
        allInstances.some(site =>
            Object.values(site?.rooms || {}).some(room => room?.visited === true)
        )
    ) {
        items.push('branching delves & regional dungeons');
    }
    if (Number(stats.bosses || 0) >= 1) {
        items.push('regional Zone Boss showdowns');
    }
    if (Number(stats.innStays || 0) >= 1 || Boolean(stats.highRoller)) {
        items.push('settlement inn lodging');
    }
    if (
        Number(stats.curiosSold || 0) >= 1 ||
        (inventory.curios?.length || 0) >= 1
    ) {
        items.push('salvaged curios & local brokers');
    }
    if (distinctPhysical >= 2) {
        items.push('multi-region overland travel & border roads');
    }
    if (
        Boolean(stats.offRoader) ||
        zones.some(z => z?.flavor?.swerved === true)
    ) {
        items.push('Crossroads Swerving & charted long-haul expeditions');
    }
    if (zones.some(z => Number(z?.stayAct || 1) >= 2)) {
        items.push('multi-act extended stays in one region');
    }
    if (Number(stats.deaths || 0) >= 1) {
        items.push('Respawn Stone return');
    }

    return items;
}

function escapeRecallRegex(text) {
    return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripRecallCode(text) {
    return String(text ?? '')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/`[^`\n]*`/g, ' ');
}

function extractRecallTokens(text, minLen = 3) {
    const stopwords = CHRONICLE_CONFIG.recallStopwords;
    const raw = String(text ?? '').toLowerCase().match(/[a-z][a-z'’-]{1,}/g) || [];
    const tokens = new Set();

    for (const piece of raw) {
        const cleaned = piece.replace(/^['’-]+|['’-]+$/g, '');
        if (cleaned.length >= minLen && !stopwords.has(cleaned)) {
            tokens.add(cleaned);
        }
        // Also split hyphenated compounds ("cinder-reach" -> "cinder", "reach")
        if (cleaned.includes('-') || cleaned.includes('’') || cleaned.includes("'")) {
            for (const sub of cleaned.split(/['’-]+/)) {
                if (sub.length >= minLen && !stopwords.has(sub)) {
                    tokens.add(sub);
                }
            }
        }
    }

    return tokens;
}

function haystackMatchesPhrase(haystack, phrase) {
    const cleaned = String(phrase ?? '').trim().toLowerCase();
    if (cleaned.length < 3) return false;
    const pattern = new RegExp(`\\b${escapeRecallRegex(cleaned)}\\b`, 'i');
    return pattern.test(haystack);
}

/*
 * Pure on-demand recall scanner. Wakes past regions, past town NPCs,
 * tagged past beats, and resolved subplots strictly when mentioned in
 * the player's latest message. Uses strict `turnPosition > lastRecalled`
 * cooldown so swiping the same turn always re-injects the same recall.
 */
export function findRelevantChronicleRecall(state, userText, turnPosition = 0) {
    const cleanText = stripRecallCode(userText).trim();
    if (!state?.world || cleanText.length < 3) {
        return { items: [], keys: [] };
    }

    const haystack = cleanText.toLowerCase();
    const userTokens = extractRecallTokens(cleanText, 3);
    const lastRecalled = state.chronicles?.lastRecalled || {};

    const isOnCooldown = key => {
        const last = lastRecalled[key];
        return (
            Number.isInteger(last) &&
            Number.isInteger(turnPosition) &&
            turnPosition > last &&
            turnPosition - last <= CHRONICLE_CONFIG.recallCooldownSlots
        );
    };

    const physicalRegions = allPhysicalRegions(state);
    const pastRegions = physicalRegions.filter(region => !region.isCurrent);
    const completedQuests = state.quests?.completed || [];
    const candidates = [];
    const matchedRegionOrigins = new Set();

    // 1. Past pinned NPCs (highest precision: proper name only)
    for (const region of pastRegions) {
        const settlement = region.settlementId
            ? state.world.settlements?.[region.settlementId]
            : null;
        const castEntries = Object.values(settlement?.cast || {});
        if (castEntries.length === 0) continue;

        const regionBeats = region.zones.flatMap(
            z => state.chronicles?.regions?.[z]?.beats || []
        );

        for (const npc of castEntries) {
            if (!npc?.name) continue;
            const key = `npc:${region.canonicalSettlementId || region.originZone}:${npc.name.toLowerCase()}`;
            if (isOnCooldown(key)) continue;

            const exactFull = haystackMatchesPhrase(haystack, npc.name);
            const nameWords = [...extractRecallTokens(npc.name, 3)];
            const tokenHit = nameWords.some(word => userTokens.has(word));
            if (!exactFull && !tokenHit) continue;

            const relatedBeats = regionBeats
                .filter(beat =>
                    haystackMatchesPhrase(beat.text || '', npc.name) ||
                    (beat.tags || []).some(tag =>
                        haystackMatchesPhrase(tag, npc.name)
                    )
                )
                .slice(-2);

            const lines = [
                `**${npc.name}** (${npc.role}${npc.look ? ` · ${npc.look}` : ''}) — ${region.settlementName}, ${region.regionName}`,
                npc.blurb,
                ...relatedBeats.map(beat => `• ${beat.text}`)
            ];

            candidates.push({
                key,
                kind: 'npc',
                priority: exactFull ? 4 : 3,
                score: exactFull ? 100 : 80,
                text: lines.join('\n')
            });
        }
    }

    // 2. Past physical regions & settlements (grouped across multi-act stays)
    for (const region of pastRegions) {
        const key = `region:${region.originZone}`;
        if (isOnCooldown(key)) continue;

        const validRegionName =
            region.nameEstablished && !/^Uncharted\b/i.test(region.regionName)
                ? region.regionName
                : null;
        const validSettlementName =
            region.settlementNameEstablished && !/^Uncharted\b/i.test(region.settlementName)
                ? region.settlementName
                : null;

        let priority = 0;
        let score = 0;

        if (
            (validRegionName && haystackMatchesPhrase(haystack, validRegionName)) ||
            (validSettlementName && haystackMatchesPhrase(haystack, validSettlementName))
        ) {
            priority = 3;
            score = 95;
        } else {
            const distinctive = new Set([
                ...(validRegionName ? extractRecallTokens(validRegionName, 3) : []),
                ...(validSettlementName ? extractRecallTokens(validSettlementName, 3) : [])
            ]);
            let hits = 0;
            for (const word of distinctive) {
                if (userTokens.has(word)) hits++;
            }
            if (hits > 0) {
                priority = 2;
                score = 60 + hits * 10;
            }
        }

        if (priority === 0) continue;
        matchedRegionOrigins.add(region.originZone);

        const settlement = region.settlementId
            ? state.world.settlements?.[region.settlementId]
            : null;
        const repTier = region.reputationKey
            ? state.reputation?.[region.reputationKey]?.tier || 'Unknown'
            : null;

        const zoneSet = new Set(region.zones);
        const actsLines = [];
        for (const z of region.zones) {
            const zRec = state.world.zones[z];
            const actLabel = region.zones.length > 1
                ? `Act ${Number(zRec?.stayAct || 1)}`
                : 'Regional arc';
            if (zRec?.spine?.established) {
                const msqStatus = zRec.msq?.status || 'open';
                const statusNote = msqStatus === 'completed'
                    ? `resolved (defeated ${zRec.spine.bossConcept})`
                    : msqStatus === 'failed'
                        ? `failed (${zRec.spine.bossConcept} unbroken)`
                        : 'left open';
                actsLines.push(`${actLabel}: ${zRec.spine.publicTension} [${statusNote}]`);
            }
        }

        const regionCompleted = completedQuests
            .filter(q => zoneSet.has(q?.msq?.zone ?? q?.seed?.zone) && q.isMsq !== true)
            .map(q => q.title)
            .slice(-4);

        const regionBeats = region.zones.flatMap(
            z => state.chronicles?.regions?.[z]?.beats || []
        );

        const castRoster = Object.values(settlement?.cast || {})
            .map(entry => `${entry.name} (${entry.role})`)
            .slice(0, 6);

        const lines = [
            `**Past Region — ${region.regionName}** (Settlement: ${region.settlementName}` +
                `${repTier ? ` · Standing: ${repTier}` : ''})`,
            ...(region.geography || region.flavorLabel
                ? [`Setting: ${[region.geography, region.flavorLabel].filter(Boolean).join(' · ')}`]
                : []),
            ...actsLines,
            ...(regionCompleted.length > 0
                ? [`Completed contracts: ${regionCompleted.join('; ')}`]
                : []),
            ...regionBeats.slice(-5).map(beat => `• ${beat.text}`),
            ...(castRoster.length > 0
                ? [`Known locals: ${castRoster.join(', ')}`]
                : [])
        ];

        candidates.push({
            key,
            kind: 'region',
            priority,
            score,
            text: lines.join('\n')
        });
    }

    // 3. Tagged beats in past regions not already recalled as a whole region
    for (const region of pastRegions) {
        if (matchedRegionOrigins.has(region.originZone)) continue;
        const regionBeats = region.zones.flatMap(
            z => state.chronicles?.regions?.[z]?.beats || []
        );

        for (const beat of regionBeats) {
            const tags = Array.isArray(beat?.tags) ? beat.tags : [];
            if (tags.length === 0) continue;

            const key = `beat:${beat.id}`;
            if (isOnCooldown(key)) continue;

            let matched = false;
            for (const tag of tags) {
                const words = tag.split(/\s+/).filter(Boolean);
                if (words.length >= 2 && haystackMatchesPhrase(haystack, tag)) {
                    matched = true;
                    break;
                }
                const tagTokens = extractRecallTokens(tag, 4);
                for (const token of tagTokens) {
                    if (userTokens.has(token)) {
                        matched = true;
                        break;
                    }
                }
                if (matched) break;
            }

            if (!matched) continue;

            candidates.push({
                key,
                kind: 'beat',
                priority: 1,
                score: 40,
                text: `**Past Event (${region.regionName}):** ${beat.text}`
            });
        }
    }

    // 4. Resolved subplots (previously stored but dormant after resolution)
    for (const subplot of Object.values(state.world?.subplots || {})) {
        if (subplot?.status !== 'resolved' || !subplot.id || !subplot.text) {
            continue;
        }
        const key = `subplot:${subplot.id}`;
        if (isOnCooldown(key)) continue;

        const slugPhrase = subplot.id.replace(/[-_:]+/g, ' ').trim();
        const slugWords = slugPhrase.split(/\s+/).filter(Boolean);
        const slugTokens = [...extractRecallTokens(slugPhrase, 5)];
        const textTokens = [...extractRecallTokens(subplot.text, 4)];

        const slugPhraseHit =
            slugWords.length >= 2 && haystackMatchesPhrase(haystack, slugPhrase);
        const slugTokenHit =
            slugWords.length === 1 && slugTokens.some(t => userTokens.has(t));
        const textHitCount = textTokens.filter(t => userTokens.has(t)).length;

        if (!slugPhraseHit && !slugTokenHit && textHitCount < 2) continue;

        const originName = zoneDisplayName(
            state,
            subplot.resolvedAtZone || subplot.startedAtZone || 1
        );

        candidates.push({
            key,
            kind: 'subplot',
            priority: slugPhraseHit ? 3 : 2,
            score: slugPhraseHit ? 85 : 50 + textHitCount * 5,
            text: `**Resolved Subplot [${subplot.id}] (${originName}):** ${subplot.text}`
        });
    }

    candidates.sort(
        (a, b) =>
            b.priority - a.priority ||
            b.score - a.score ||
            a.key.localeCompare(b.key)
    );

    const items = [];
    let totalChars = 0;

    for (const candidate of candidates) {
        if (items.length >= CHRONICLE_CONFIG.maxRecallItems) break;

        let text = candidate.text;
        const remaining = CHRONICLE_CONFIG.maxRecallChars - totalChars;

        if (items.length > 0 && text.length > remaining) continue;
        if (text.length > CHRONICLE_CONFIG.maxRecallChars) {
            text = `${text.slice(0, CHRONICLE_CONFIG.maxRecallChars - 1)}…`;
        }

        items.push({
            key: candidate.key,
            kind: candidate.kind,
            text
        });
        totalChars += text.length;
    }

    return {
        items,
        keys: items.map(item => item.key)
    };
}
// This is the end of core.js

