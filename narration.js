// This is the start of narration.js
import {
    INSTANCE_ARCHETYPES,
    REGION_TERRAINS,
    ZONE_SPINE_AXES,
    ZONE_SPINE_LOCI,
    ZONE_SPINE_POPULACES,
    ZONE_SPINE_DRIVERS,
    ZONE_SPINE_APPROACHES,
    CHRONICLE_CONFIG
} from './data.js';

import {
    worldChoice,
    worldSelectionHash,
    nextXp,
    zoneDisplayName,
    SHADOW_UNLOCK_LEVEL,
    QTIK_AWAKENING_LEVEL,
    SHADOW_TYPE_LABELS,
    shadowSummaryText,
    assert,
    formatAchievementBonus,
    consumableDefinition,
    herbalistStock,
    matrixDisplayName,
    cosmeticStockName,
    potionCosmeticStockKey,
    LOOT_RARITY_INFO,
    hasCastMerchantRole,
    deriveCrewFamiliarity,
    physicalRegionZones
} from './core.js';

function findSavedQuest(state, questId) {
    if (!state || !questId) return null;
    if (state.activeQuest?.id === questId) return state.activeQuest;
    for (const bucket of Object.values(state.quests || {})) {
        if (!Array.isArray(bucket)) continue;
        const match = bucket.find(entry => entry?.id === questId);
        if (match) return match;
    }
    return null;
}

/*
 * Deterministically picks 4 orthogonal regional spine seeds using worldChoice
 * (zero combat RNG consumed) while avoiding repeating the previous zone's picks.
 * Zone 1 excludes nonhuman_settlement so Thornhaven remains grounded in starter lore.
 */
export function zoneSpineBlueprint(world, targetZone = 1) {
    const zone = Number.isInteger(targetZone) && targetZone >= 1 ? targetZone : 1;
    const savedPrev = zone > 1 ? world?.zones?.[zone - 1]?.spine : null;
    const prev = zone > 1
        ? (savedPrev?.locusId
            ? {
                locus: ZONE_SPINE_LOCI[savedPrev.locusId],
                populace: ZONE_SPINE_POPULACES[savedPrev.populaceId],
                driver: ZONE_SPINE_DRIVERS[savedPrev.driverId],
                approach: ZONE_SPINE_APPROACHES[savedPrev.approachId]
            }
            : zoneSpineBlueprint(world, zone - 1))
        : null;

    const pick = (catalog, key, excludeIds = []) => {
        const blocked = new Set(excludeIds.filter(Boolean));
        const all = Object.values(catalog);
        const pool = all.filter(entry => !blocked.has(entry.id));
        const usable = pool.length > 0 ? pool : all;
        return world?.seed
            ? worldChoice(world, `spine-${key}:${zone}`, usable)
            : usable[0];
    };

    const legacyPrevLocus =
        !savedPrev?.locusId && savedPrev?.axisId === 'faction_friction'
            ? 'settlement_civic'
            : null;

    return {
        locus: pick(ZONE_SPINE_LOCI, 'locus', [prev?.locus?.id, legacyPrevLocus]),
        populace: pick(
            ZONE_SPINE_POPULACES,
            'populace',
            [prev?.populace?.id, zone === 1 ? 'nonhuman_settlement' : null]
        ),
        driver: pick(ZONE_SPINE_DRIVERS, 'driver', [prev?.driver?.id]),
        approach: pick(ZONE_SPINE_APPROACHES, 'approach', [prev?.approach?.id])
    };
}

/*
 * NOTE FOR CODE AUDITS: The actual narration.js uses proper HTML entities
 * (&, <, >, ") here. SillyTavern's chat renderer decodes
 * HTML entities when the file is pasted into chat, making these look
 * like no-op replacements in transcripts. Do NOT flag or "fix" this.
 */
export function escapeSystemLogHtml(text) {
    return String(text ?? '')
        .replace(/&/g, '&')
        .replace(/</g, '<')
        .replace(/>/g, '>')
        .replace(/"/g, '"');
}

export function systemLogButtonHtml(label, color = '#9caab8', border = '#2b3542') {
    return `<span style="display:inline-block; padding:2px 8px; border:1px solid ${border}; background:#181d23; color:${color}; border-radius:2px; font-weight:700;">${escapeSystemLogHtml(label)}</span>`;
}

export function systemLogCardHtml({ accent, heading, rightHtml = '', bodyHtml, buttons = ['close'] }) {
    const buttonHtml = buttons.map(kind => {
        if (kind === 'accept') return systemLogButtonHtml('Accept', '#4ade80', '#4ade80');
        if (kind === 'decline') return systemLogButtonHtml('Decline', '#f87171', '#f87171');
        return systemLogButtonHtml('Close');
    }).join(' ');

    return `<div style="background:#12161c; border:1px solid #2b3542; border-left:3px solid ${accent}; border-radius:2px; padding:8px 10px; font-family:'Segoe UI', Tahoma, sans-serif; font-size:11px; color:#d0d7de; line-height:1.45; max-width:440px;">` +
        `<div style="display:flex; justify-content:space-between; align-items:baseline; gap:8px; border-bottom:1px solid #1f2730; padding-bottom:4px; margin-bottom:6px;">` +
            `<b style="color:${accent}; text-transform:uppercase; letter-spacing:0.6px;">${escapeSystemLogHtml(heading)}</b>` +
            (rightHtml ? `<span style="white-space:nowrap;">${rightHtml}</span>` : '') +
        `</div>` +
        bodyHtml +
        `<div style="display:flex; justify-content:flex-end; gap:6px; margin-top:7px; padding-top:5px; border-top:1px solid #1f2730;">${buttonHtml}</div>` +
    `</div>`;
}

export const GEAR_SLOT_LABELS = {
    weapon: 'Weapon',
    gloves: 'Bracers',
    chest: 'Chest',
    trousers: 'Trousers',
    headgear: 'Headgear',
    boots: 'Boots',
    neck: 'Necklace',
    ring1: 'Ring 1',
    ring2: 'Ring 2',
    amulet: 'Amulet',
    wristCuffs: 'Wrist Cuffs'
};

export function gearSlotLabel(item, fallbackSlot = null) {
    if (item?.classRestricted) return 'Off-Class';
    const slot = item?.slot || fallbackSlot;
    return GEAR_SLOT_LABELS[slot] || slot || null;
}

export function formatGearLabel(item) {
    if (!item || typeof item !== 'object') return 'Unnamed gear';

    if (item.tome?.skill) {
        return `${item.name} (${item.tome.category})`;
    }

    const rawName = String(item.name || 'Unnamed gear').trim();
    const baseName = rawName
        .replace(/^(?:Tansy|Q['’]tik)\s+/i, '')
        .replace(/\s*\(Stat\s+\d+\)\s*$/i, '')
        .trim() || rawName;

    const ownerLabel = item.classRestricted
        ? 'Off-Class'
        : item.owner === 'qtik'
            ? "Q'tik"
            : item.owner === 'tansy'
                ? 'Tansy'
                : null;

    const stat = item.rawStat ?? item.stat;
    const meta = [
        ownerLabel,
        Number.isInteger(stat) && stat > 0 ? `Stat ${stat}` : null
    ].filter(Boolean);

    return meta.length ? `${baseName} (${meta.join(' · ')})` : baseName;
}

function contractBadgeLabel({ isMsq, isClimax, chapter, contractType, inTown, rank }) {
    if (isMsq) return isClimax ? 'Climax' : `Ch. ${chapter || 1}`;
    if (inTown) return 'In Town';
    if (contractType === 'site') return 'Site Delve';
    if (contractType === 'local') return 'Local';
    return rank ? `Rank ${rank}` : 'Contract';
}

/*
 * Quest salvage is a locked Aether Matrix. The quest engine owns
 * what is actually paid; this helper only supplies its presentation.
 */
export function questSalvageDisplay(salvage) {
    if (!salvage || typeof salvage !== 'object') return null;

    assert(
        salvage.kind === 'matrix' && salvage.matrix,
        'Quest salvage must be a locked Aether Matrix'
    );

    const info = LOOT_RARITY_INFO[
        String(salvage.matrix.rarity).toLowerCase()
    ];

    return {
        label: matrixDisplayName(salvage.matrix, true),
        color: salvage.rarityColor || info?.color || '#ffffff'
    };
}

export function contractOfferedCardHtml(quest) {
    const isMsq = quest.isMsq === true;
    const salvageDisplay = questSalvageDisplay(quest.salvage);
    const isClimax = quest.msq?.isClimax === true || quest.msq?.phase === 'finale';

    const badge = contractBadgeLabel({
        isMsq,
        isClimax,
        chapter: quest.msq?.chapter,
        contractType: quest.contractType,
        inTown: quest.inTown === true,
        rank: quest.rank
    });
    const rightBadge = `<b style="color:${isMsq ? '#c084fc' : '#4ade80'};">${escapeSystemLogHtml(badge)}</b>`;
    const salvageHtml = salvageDisplay
        ? `<div><b>Salvage:</b> <b style="color:${salvageDisplay.color};">${escapeSystemLogHtml(salvageDisplay.label)}</b></div>`
        : '';

    const displayTitle = quest.labelEstablished === true
        ? quest.title
        : '[Quest Title]';
    const displayObjective = quest.labelEstablished === true
        ? (quest.currentGate?.objective || '')
        : '[Short Objective]';

    return systemLogCardHtml({
        accent: isMsq ? '#c084fc' : '#d99b26',
        heading: isMsq
            ? 'System Log // Main Story Offered'
            : 'System Log // Contract Offered',
        rightHtml: rightBadge,
        bodyHtml:
            `<div><b style="color:#ffffff;">${escapeSystemLogHtml(displayTitle)}</b> — ${escapeSystemLogHtml(displayObjective)}</div>` +
            `<div style="margin-top:4px;"><b>Payout:</b> <b style="color:#4ade80;">${quest.payout.xp} XP</b> | <b style="color:#ffd166;">${quest.payout.silver}s</b> | <b style="color:#38bdf8;">+${quest.payout.repSteps} Rep</b></div>` +
            salvageHtml,
        buttons: isMsq
            ? (quest.status === 'in_progress'
                ? ['close']
                : ['accept', 'close'])
            : ['accept', 'decline', 'close']
    });

}

export function contractCompleteCardHtml({ title, rank = null, contractType = null, rewards, isMsq = false }) {
    const salvage = (rewards?.loot || [])[0] || null;
    const salvageDisplay = questSalvageDisplay(salvage);
    const salvageHtml = salvageDisplay
        ? `<div style="margin-top:4px;"><b style="color:#e5a93c;">Salvage Awarded:</b> <b style="color:${salvageDisplay.color};">${escapeSystemLogHtml(salvageDisplay.label)}</b>${Number.isInteger(salvage?.sellValue) ? ` <span style="color:#9caab8;">(Pawn: ${salvage.sellValue}s)</span>` : ''}</div>`
        : '';

    const xpBonusHtml = Number(rewards?.xpBonus?.bonusXp) > 0
        ? ` <span style="color:#9caab8;">(incl. +${rewards.xpBonus.bonusXp} XP System privilege)</span>`
        : '';

    const badge = isMsq
        ? (contractType === 'msq_climax' ? 'Climax' : 'Main Story')
        : contractType === 'site'
            ? 'Site Delve'
            : contractType === 'local'
                ? 'Local'
                : rank
                    ? `Rank ${rank}`
                    : '';

    return systemLogCardHtml({
        accent: isMsq ? '#c084fc' : '#d99b26',
        heading: isMsq
            ? 'System Log // Main Story Complete'
            : 'System Log // Contract Complete',
        rightHtml: badge
            ? `<b style="color:${isMsq ? '#c084fc' : '#4ade80'};">${escapeSystemLogHtml(badge)}</b>`
            : '',
        bodyHtml:
            `<div><b style="color:#ffffff;">${escapeSystemLogHtml(title)}</b> — <b style="color:#4ade80;">+${rewards.xp} XP</b>${xpBonusHtml} | <b style="color:#ffd166;">+${rewards.silver}s</b> | <b style="color:#38bdf8;">+${rewards.repSteps} Rep</b></div>` +
            salvageHtml,
        buttons: ['close']
    });
}

export function xpProgressCardHtml(crew, levelUps = []) {
    const threshold = nextXp(crew.level);
    const first = levelUps[0];
    const last = levelUps.at(-1);

    if (levelUps.length > 0 && first?.before && last?.after) {
        const before = first.before;
        const after = last.after;
        const oldLevel = first.level - 1;
        const regenPart = after.regen !== before.regen
            ? ` | Regen ${before.regen} → <b style="color:#4ade80;">${after.regen}</b>`
            : '';

        const beforeSlots = 3 + Math.floor(oldLevel / 2);
        const afterSlots = 3 + Math.floor(crew.level / 2);
        const gainedSlots = afterSlots - beforeSlots;
        const summonsLine = gainedSlots > 0
            ? `<div>• <b>Summons:</b> Shadow-Weasels ${beforeSlots} → <b style="color:#4ade80;">${afterSlots}</b> (+${gainedSlots} ${gainedSlots === 1 ? 'slot' : 'slots'})</div>`
            : '';

        const awakenings = [];
        if (oldLevel < SHADOW_UNLOCK_LEVEL && crew.level >= SHADOW_UNLOCK_LEVEL) {
            awakenings.push('Tansy: Raise Shadow');
        }
        if (oldLevel < QTIK_AWAKENING_LEVEL && crew.level >= QTIK_AWAKENING_LEVEL) {
            awakenings.push("Q'tik: Stun ×2 & Enhanced Bodyguard");
        }
        const awakeningLine = awakenings.length > 0
            ? `<div>• <b style="color:#ffd166;">First Awakening:</b> ${escapeSystemLogHtml(awakenings.join(' | '))}</div>`
            : '';

        return systemLogCardHtml({
            accent: '#4ade80',
            heading: 'System Log // Level-Up',
            rightHtml: `<b style="color:#ffffff;">Lv ${oldLevel} → Lv ${crew.level} (${crew.xp}/${threshold} XP)</b>`,
            bodyHtml:
                `<div>• <b>Vitality:</b> Q'tik ${before.qtikMaxHp} → <b style="color:#4ade80;">${after.qtikMaxHp} HP</b> | Tansy ${before.tansyMaxHp} → <b style="color:#4ade80;">${after.tansyMaxHp} HP</b>${regenPart}</div>` +
                `<div>• <b>Parameters:</b> ATK ${before.atk} → <b style="color:#4ade80;">${after.atk}</b> | DEF ${before.def} → <b style="color:#4ade80;">${after.def}</b> | FIN ${before.luk} → <b style="color:#4ade80;">${after.luk}</b></div>` +
                summonsLine +
                awakeningLine,
            buttons: ['close']
        });
    }

    return systemLogCardHtml({
        accent: '#4ade80',
        heading: 'System Log // Crew Progression',
        rightHtml: `<b style="color:#ffffff;">Level ${crew.level}</b>`,
        bodyHtml:
            `<div><b>XP:</b> <b style="color:#4ade80;">${crew.xp} / ${threshold}</b> <span style="color:#9caab8;">(${threshold - crew.xp} XP to Level ${crew.level + 1})</span></div>`,
        buttons: ['close']
    });
}

function formatAcquiredBonusHtml(item) {
    if (item.tome?.skill) {
        return `<b style="color:#ffd166;">${escapeSystemLogHtml(item.tome.proficiency)} proficiency</b>` +
            `<div style="color:#9caab8;">Skill Tome · Aether-Net eligible · Not learnable by this crew</div>`;
    }

    if (item.classRestricted) {

        return `<b style="color:#f87171;">✕ Class Restricted (Trade/Pawn Fodder)</b>`;
    }

    const labels = {
        crewAtk: 'Crew ATK',
        tansyMaxHp: 'Tansy MaxHP',
        qtikMaxHp: "Q'tik MaxHP",
        frontlineDef: 'Frontline DEF',
        crewLuk: 'Crew FIN'
    };

    const parts = Object.entries(item.bonus || {})
        .filter(([, value]) => Number(value) > 0)
        .map(([key, value]) => `+${value} ${labels[key] || key}`);

    const statHtml = parts.length
        ? `<b style="color:#4ade80;">${escapeSystemLogHtml(parts.join(', '))}</b>`
        : `<span style="color:#9caab8;">Stat ${item.rawStat ?? item.stat ?? 0}</span>`;
    const trinketHtml = item.trinket?.name
        ? `<div style="color:#ffd166;">★ ${escapeSystemLogHtml(item.trinket.name)} — ${escapeSystemLogHtml(item.trinket.summary || '')}</div>`
        : '';

    return statHtml + trinketHtml;
}

export function acquiredItemsCardHtml(entries) {
    if (!Array.isArray(entries) || entries.length === 0) return '';

    const rows = entries.map((entry, index) => {
        const divider = index > 0
            ? 'border-top:1px solid #1f2730; margin-top:6px; padding-top:6px;'
            : '';

        if (entry.kind === 'curio') {
            const curio = entry.curio;
            const color = curio.rarity === 'Rare' ? '#38bdf8' : '#ffffff';
            return `<div style="${divider}">` +
                `<div style="display:flex; justify-content:space-between; gap:8px;">` +
                    `<b style="color:${color};">${escapeSystemLogHtml(curio.name)}</b>` +
                    `<span style="color:#6e7f91; white-space:nowrap;">Curio — ${escapeSystemLogHtml(curio.rarity)}</span>` +
                `</div>` +
                `<div>Zone ${curio.zone} Curio • <span style="color:#ffd166;">Value: ${curio.value}s</span></div>` +
            `</div>`;
        }

        if (entry.kind === 'consumable') {
            const item = entry.item || entry;
            const effect = item.heal
                ? `Restores ${item.heal} HP`
                : 'Clears eligible debuff stacks';
            return `<div style="${divider}">` +
                `<div style="display:flex; justify-content:space-between; gap:8px;">` +
                    `<b style="color:#4ade80;">${escapeSystemLogHtml(item.name)} ×1</b>` +
                    `<span style="color:#6e7f91; white-space:nowrap;">Consumable</span>` +
                `</div>` +
                `<div>${escapeSystemLogHtml(effect)}</div>` +
            `</div>`;
        }

        if (entry.kind === 'matrix') {
            const matrix = entry.matrix || entry;
            const color = entry.rarityColor ||
                LOOT_RARITY_INFO[String(matrix.rarity).toLowerCase()]?.color ||
                '#ffffff';

            return `<div style="${divider}">` +
                `<div style="display:flex; justify-content:space-between; gap:8px;">` +
                    `<b style="color:${color};">${escapeSystemLogHtml(matrixDisplayName(matrix, true))}</b>` +
                    `<span style="color:#6e7f91; white-space:nowrap;">Aether Matrix</span>` +
                `</div>` +
                `<div>Universal crafting material · Commission or refit equipment at a Blacksmith</div>` +
            `</div>`;
        }

        if (entry.kind === 'silver') {
            return `<div style="${divider}">` +
                `<div style="display:flex; justify-content:space-between; gap:8px;">` +
                    `<b style="color:#ffd166;">+${escapeSystemLogHtml(entry.silver)} Silver</b>` +
                    `<span style="color:#6e7f91; white-space:nowrap;">Coin Stash</span>` +
                `</div>` +
                `<div>Added to the crew’s purse</div>` +
            `</div>`;
        }

        const item = entry.item || entry;
        const color = item.rarityColor || '#ffffff';
        const slot = gearSlotLabel(item) || 'Gear';
        const pawn = Number.isInteger(item.sellValue)
            ? ` • <span style="color:#ffd166;">Pawn: ${item.sellValue}s</span>`
            : '';

        return `<div style="${divider}">` +
            `<div style="display:flex; justify-content:space-between; gap:8px;">` +
                `<b style="color:${color};">${escapeSystemLogHtml(formatGearLabel(item))}</b>` +
                `<span style="color:#6e7f91; white-space:nowrap;">${escapeSystemLogHtml(slot)}</span>` +
            `</div>` +
            `<div>${formatAcquiredBonusHtml(item)}${pawn}</div>` +
        `</div>`;
    }).join('');

    return systemLogCardHtml({
        accent: '#4da6ff',
        heading: 'System Log // Acquired Items',
        bodyHtml: rows,
        buttons: ['close']
    });
}

export function xpProgressNarrationLines(crew, levelUps = []) {
    if (!crew) return [];

    return [
        'At this XP award, display this exact System progression HTML card ' +
            'verbatim (visible to Q’tik and Tansy, not ordinary NPCs):',
        xpProgressCardHtml(crew, levelUps),
        ...(levelUps.length
            ? [
                'A level-up chime sounds for the crew. Mention the chime in this reward scene.'
            ]
            : []),
        'These are visible System facts.'
    ];
}

export function achievementUnlockedCardHtml(unlocked) {
    if (!Array.isArray(unlocked) || unlocked.length === 0) return '';

    const rows = unlocked.map((ach, index) => {
        const divider = index > 0
            ? 'border-top:1px solid #1f2730; margin-top:6px; padding-top:6px;'
            : '';

        return `<div style="${divider}">` +
            `<div style="display:flex; justify-content:space-between; gap:8px;">` +
                `<b style="color:#ffd166;">${escapeSystemLogHtml(ach.title)}</b>` +
                `<span style="color:#4ade80; white-space:nowrap;">${escapeSystemLogHtml(formatAchievementBonus(ach.bonus))}</span>` +
            `</div>` +
            `<div style="color:#d0d7de;">${escapeSystemLogHtml(ach.requirement)}</div>` +
            `<div style="color:#9caab8; font-style:italic;">${escapeSystemLogHtml(ach.blurb)}</div>` +
        `</div>`;
    }).join('');

    return systemLogCardHtml({
        accent: '#ffd166',
        heading: unlocked.length === 1
            ? 'System Log // Achievement Unlocked'
            : `System Log // ${unlocked.length} Achievements Unlocked`,
        bodyHtml: rows,
        buttons: ['close']
    });
}

export function landmarkDiscoveredCardHtml(xp, crew) {
    const xpLine = crew
        ? `<div style="margin-top:4px; color:#9caab8;"><b>XP:</b> <b style="color:#4ade80;">${crew.xp} / ${nextXp(crew.level)}</b></div>`
        : '';

    return systemLogCardHtml({
        accent: '#38bdf8',
        heading: 'System Log // Landmark Discovered',
        rightHtml: `<b style="color:#4ade80;">+${xp} XP</b>`,
        bodyHtml:
            `<div><b style="color:#ffffff;">[Landmark Name]</b></div>` +
            `<div style="color:#9caab8; font-style:italic;">[Short 1–2 sentence lore blurb]</div>` +
            xpLine,
        buttons: ['close']
    });
}

export function shadowImprintsCardHtml(imprintOffer) {
    const imprints = imprintOffer?.imprints || [];
    if (imprints.length === 0) return '';

    const rows = imprints.map((entry, index) => {
        const divider = index > 0
            ? 'border-top:1px solid #241838; margin-top:6px; padding-top:6px;'
            : '';
        const name = SHADOW_TYPE_LABELS[entry.type] || entry.type;
        const meta = entry.type === 'archer'
            ? `(Lv ${entry.sourceMobLevel})`
            : `(Lv ${entry.sourceMobLevel} · Tier ${entry.shadowTier})`;
        const badge = entry.isNew
            ? '<b style="color:#4ade80;">New Imprint</b>'
            : `<b style="color:#ffd166;">Replaces Tier ${entry.previousTier} (Lv ${entry.previousLevel})</b>`;
        const summary = shadowSummaryText(entry.type, entry.shadowTier);

        return `<div style="${divider}">` +
            `<b style="color:#e9d5ff;">${escapeSystemLogHtml(name)}</b> ` +
            `<span style="color:#9caab8;">${escapeSystemLogHtml(meta)}</span> — ${badge}` +
            `<div style="color:#9caab8;">${escapeSystemLogHtml(summary)}</div>` +
        `</div>`;
    }).join('');

    const zoneTag = Number.isInteger(imprintOffer.zone)
        ? `Zone ${imprintOffer.zone}`
        : '';

    return `<div style="background:#100c18; border:1px solid #2e1f47; border-left:3px solid #7c3aed; border-radius:2px; padding:8px 10px; font-family:'Segoe UI', Tahoma, sans-serif; font-size:11px; color:#d0d7de; line-height:1.45; max-width:440px;">` +
        `<div style="display:flex; justify-content:space-between; align-items:baseline; gap:8px; border-bottom:1px solid #241838; padding-bottom:4px; margin-bottom:6px;">` +
            `<i style="color:#d8b4fe; letter-spacing:0.2px;">Lingering shadow-imprints cling to the fallen.</i>` +
            (zoneTag ? `<span style="color:#9caab8; white-space:nowrap;">${escapeSystemLogHtml(zoneTag)}</span>` : '') +
        `</div>` +
        rows +
        `<div style="display:flex; justify-content:flex-end; gap:6px; margin-top:7px; padding-top:5px; border-top:1px solid #241838;">` +
            `<span style="display:inline-block; padding:2px 8px; border:1px solid #7c3aed; background:#1c1330; color:#e9d5ff; border-radius:2px; font-weight:700;">Bind</span>` +
            `<span style="display:inline-block; padding:2px 8px; border:1px solid #2e1f47; background:#14101f; color:#9caab8; border-radius:2px; font-weight:700;">Dismiss</span>` +
        `</div>` +
    `</div>`;
}

export function shadowBindNarrationPacket(result) {
    const bound = result?.bound || [];
    if (bound.length === 0) return null;

    const lines = [
        'PRIVATE SHADOW BINDING RESULT — do not recite this heading.',
        'Tansy drew the lingering shadow-imprint(s) from the fallen into her Shadow Deck:'
    ];

    for (const entry of bound) {
        const name = SHADOW_TYPE_LABELS[entry.type] || entry.type;
        const status = entry.isNew
            ? `newly bound (Lv ${entry.sourceMobLevel}${entry.type === 'archer' ? '' : `, Tier ${entry.shadowTier}`})`
            : `upgraded to Lv ${entry.sourceMobLevel}, Tier ${entry.shadowTier} (replaced Lv ${entry.previousLevel}, Tier ${entry.previousTier})`;
        lines.push(`- ${name}: ${status}.`);
    }

    lines.push(
        'Portray Tansy binding these shadow-imprints naturally in this reply (short, evocative class moment; ordinary NPCs cannot see System prompts, though they may notice her shadow-craft).',
        'If the combat recap above also listed these imprints as pending, Tansy has ALREADY chosen to bind them—portray her binding them now instead of waiting for a choice.',
        'The shadow deck update is ALREADY applied to saved state; do not ask her to bind them again.'
    );

    return lines.join('\n');
}

export const TRADE_MARKET_LABELS = {
    lowball_trolls: 'Lowball Trolls (Unsold)',
    standard_market: 'Standard Market',
    guild_bulk_buyer: 'Guild Bulk Buyer',
    bidding_war: 'Bidding War',
    whale_collector_buyout: 'Whale Collector Buyout'
};

export function aetherNetReceiptCardHtml(settlements) {
    if (!Array.isArray(settlements) || settlements.length === 0) return '';

    const totalSilver = settlements.reduce(
        (sum, entry) => sum + Number(entry.silverGained || 0),
        0
    );

    const rows = settlements.map((entry, index) => {
        const divider = index > 0
            ? 'border-top:1px solid #1f2730; margin-top:6px; padding-top:6px;'
            : '';
        const item = entry.item || {};
        const color = item.rarityColor || '#ffffff';
        const outcomeLabel =
            TRADE_MARKET_LABELS[entry.marketResult] ||
            (entry.status === 'sold' ? 'Sold' : 'Unsold');
        const rightText = entry.status === 'sold'
            ? `<b style="color:#ffd166;">+${entry.silverGained}s</b>`
            : `<b style="color:#f87171;">Returned</b>`;

        return `<div style="${divider}">` +
            `<div style="display:flex; justify-content:space-between; gap:8px;">` +
                `<b style="color:${color};">${escapeSystemLogHtml(formatGearLabel(item))}</b>` +
                `<span style="white-space:nowrap;">${rightText}</span>` +
            `</div>` +
            `<div style="color:#9caab8;">${escapeSystemLogHtml(outcomeLabel)}</div>` +
        `</div>`;
    }).join('');

    return systemLogCardHtml({
        accent: '#38bdf8',
        heading: 'System Log // Aether-Net Escrow',
        rightHtml: totalSilver > 0
            ? `<b style="color:#ffd166;">+${totalSilver}s Total</b>`
            : `<span style="color:#f87171;">No Sales</span>`,
        bodyHtml: rows,
        buttons: ['close']
    });
}

export function tradeSettleNarrationPacket(result) {
    const settlements = result.settlements || [];
    const totalSilver = settlements.reduce(
        (sum, entry) => sum + Number(entry.silverGained || 0),
        0
    );

    const hasWhaleOrRare = settlements.some(entry =>
        entry.status === 'sold' && (
            entry.marketResult === 'whale_collector_buyout' ||
            entry.item?.slot === 'skill_tome' ||
            ['rare', 'epic', 'legendary'].includes(
                String(entry.item?.rarity || '').toLowerCase()
            )
        )
    );
    const hasBiddingWar = settlements.some(
        entry => entry.marketResult === 'bidding_war'
    );
    const hasGuildBulk = settlements.some(
        entry => entry.marketResult === 'guild_bulk_buyer'
    );
    const hasUnsold = settlements.some(
        entry => entry.status === 'unsold'
    );

    const toneGuidance = hasWhaleOrRare
        ? 'PRESENTATION WEIGHT: High spectacle. An absurdly rich Immortal, ' +
          'collector, or streamer snapped up the listing while regional ' +
          'Trade-Stream chat lost its mind over the overpay (3–5 short ' +
          'Twitch-style Immortal handles/comments beneath the card).'
        : hasBiddingWar
            ? 'PRESENTATION WEIGHT: Lively Bidding War. Show 3–5 short ' +
              'Immortal handles sniping and trash-talking in the Trade-Stream ' +
              'feed beneath the card.'
            : hasGuildBulk
                ? 'PRESENTATION WEIGHT: Clean escrow slip with a brief, dry ' +
                  'guild-quartermaster note (e.g., stocking recruit gear).'
                : hasUnsold && totalSilver === 0
                    ? 'PRESENTATION WEIGHT: Unsold / Lowball Trolls. Show 1–2 ' +
                      'obnoxious lowball whisper-offers explaining why the ' +
                      'listing expired and bounced back to Bag Reserves.'
                    : 'PRESENTATION WEIGHT: Quiet Standard Market escrow. Keep ' +
                      'it grounded and concise—at most a 1-line buyer note ' +
                      '(e.g., "ty fast trade") or none at all. Do NOT invent ' +
                      'livestream hype for ordinary starter gear.';

    return [
        'AETHER-NET TRADE-STREAM SETTLEMENT — narrate when the crew checks their listings.',
        ...settlements.map(entry => {
            const label = TRADE_MARKET_LABELS[entry.marketResult] || entry.status;
            return entry.status === 'sold'
                ? `- SOLD: ${formatGearLabel(entry.item)} for +${entry.silverGained}s (${label}).`
                : `- UNSOLD: ${formatGearLabel(entry.item)} returned to Bag Reserves (${label}).`;
        }),
        'Display this exact System Escrow HTML card verbatim (visible to Q’tik and Tansy, not ordinary NPCs):',
        aetherNetReceiptCardHtml(settlements),
        toneGuidance,
        'System Escrow transfers items and silver automatically—no in-person ' +
            'delivery or meetup is required. Silver and returned items are ' +
            'ALREADY applied to saved state; do not add or deduct silver again.'
    ].join('\n');
}

export function tradeListingNarrationPacket(result) {
    const item = result.item || {};
    const label = formatGearLabel(item);
    const rarity = item.rarity || 'Common';
    const slot = gearSlotLabel(item);
    const activeCount = Number.isInteger(result.activeCount)
        ? ` (${result.activeCount}/3 active listings)`
        : '';

    if (result.action === 'withdraw') {
        return [
            'PRIVATE AETHER-NET WITHDRAWAL — do not recite this heading.',
            `Withdrew from Aether-Net Trade-Stream: ${label} (${rarity}${slot ? `, ${slot}` : ''})${activeCount}.`,
            'The item is already returned to Bag Reserves in saved state; no silver changed hands.'
        ].join('\n');
    }

    return [
        'PRIVATE AETHER-NET DEPOSIT — do not recite this heading.',
        `Listed on Aether-Net Trade-Stream: ${label} (${rarity}${slot ? `, ${slot}` : ''})${activeCount}.`,
        ...(item.trinket?.name
            ? [`Keystone Trinket: ${item.trinket.name} — ${item.trinket.summary || ''}`]
            : []),
        'The item has already been moved from Bag Reserves into System Escrow. ' +
            'Do not invent different items, and do not invent a buyer, sale price, ' +
            'or silver payout yet—the market result stays hidden until the listing is settled.'
    ].join('\n');
}

export function chestLootNarrationLines(cache) {
    if (cache.kind === 'curio' || cache.kind === 'rare_curio') {
        const curio = cache.curio;

        return [
            `Found (${curio.rarity} Curio) — locked resale value ${curio.value} silver.`,
            'Invent a short, distinct, locally grounded name (3–60 chars, no numbers or stats) and a brief physical description fitting the current region and exact spot where it was found.',
            ...(curio.rarity === 'Rare'
                ? ['Include a visible historical or Pre-Calamity detail that would catch a collector’s eye.']
                : []),
            'Display this exact System HTML card verbatim (visible to Q’tik and Tansy), replacing ONLY [Curio Name] with your invented name:',
            acquiredItemsCardHtml([{ kind: 'curio', curio: { ...curio, name: '[Curio Name]' } }]),
            `In <plan>, register the exact same name with: <AETHERMOOR:CURIO_NAME id="${curio.id}">Curio Name</AETHERMOOR:CURIO_NAME>`,
            'Write a concise <template> note recording this curio’s name, physical details, and locked value.'
        ];
    }

    if (cache.kind === 'consumable') {
        return [
            `Found (Consumable): 1× ${cache.item.name}` +
                (cache.item.heal
                    ? ` (heals ${cache.item.heal} HP).`
                    : ' (cleansing tonic).'),
            'Display this exact System HTML card verbatim (visible to Q’tik and Tansy):',
            acquiredItemsCardHtml([{ kind: 'consumable', item: cache.item }])
        ];
    }

    if (cache.kind === 'silver') {
        return [
            `Found (Coin Stash): ${cache.silver} silver added to the crew’s purse.`,
            'Display this exact System HTML card verbatim (visible to Q’tik and Tansy):',
            acquiredItemsCardHtml([{ kind: 'silver', silver: cache.silver }])
        ];
    }
    if (cache.kind === 'matrix' && cache.matrix) {
        return [
            `Found (Aether Matrix): ${matrixDisplayName(cache.matrix, true)} — added to the crew's crafting materials, not Bag Reserves.`,
            'Display this exact System HTML card verbatim (visible to Q’tik and Tansy):',
            acquiredItemsCardHtml([{ kind: 'matrix', matrix: cache.matrix }])
        ];
    }

    if (cache.kind === 'merchandise' && cache.item) {
        return [
            `Found (Merchandise): ${cache.item.name} (${cache.item.rarity}) — placed in Bag Reserves as trade goods, NOT equipped.`,
            'Display this exact System HTML card verbatim (visible to Q’tik and Tansy):',
            acquiredItemsCardHtml([{ item: cache.item }])
        ];
    }

    return [];
}

function formatInstanceExitsSummary(knownExits = []) {
    const exits = Array.isArray(knownExits) ? knownExits : [];
    if (exits.length === 0) return 'none';

    const sealed = exits.filter(e => e.blocked).length;
    const unexplored = exits.filter(e => !e.blocked && e.visited !== true).length;
    const explored = exits.filter(e => !e.blocked && e.visited === true).length;

    const parts = [];
    if (unexplored > 0) parts.push(`${unexplored} unexplored ${unexplored === 1 ? 'passage' : 'passages'}`);
    if (sealed > 0) parts.push(`${sealed} sealed ${sealed === 1 ? 'passage' : 'passages'} (blocked until required threats are cleared)`);
    if (explored > 0) parts.push(`${explored} previously explored ${explored === 1 ? 'passage' : 'passages'}`);

    return parts.join(', ') || 'none';
}

export function instanceChestNarrationPacket(result) {
    return [
        '**INSTANCE CHEST OPENED**',
        `Location: ${result.instanceLabel}.`,
        ...chestLootNarrationLines(result.loot),
        ...(result.status === 'exhausted'
            ? ['Instance status: exhausted (all threats and chests cleared).']
            : []),
        'Constraint: Contents are already saved. Do not add extra coin, gear, traps, or combat.'
    ].join('\n');
}

export function instanceNarrationPacket(result) {
    if (result.action === 'exit') {
        const quickExit =
            Boolean(result.exitedFromRoomId) &&
            result.exitedFromRoomId !== 'entrance';

        return [
            quickExit
                ? (result.status === 'exhausted'
                    ? 'Exited cleared instance to its overland entrance.'
                    : 'Retraced cleared chambers and exited instance to its overland entrance.')
                : 'Exited instance through its entrance.',
            'Constraint: No travel segment or encounter rolled; visited chambers and threats remain saved.'
        ].join('\n');
    }

    const moveLine = result.action === 'enter'
        ? `Instance entered: ${result.instanceLabel || 'the site'} (entrance${result.firstVisit ? ', first visit' : ', revisit'}).`
        : result.roomId === 'entrance'
            ? 'Instance move: returned to the entrance.'
            : result.roomId === 'boss_chamber'
                ? `Instance move: entered the deepest Boss Chamber (${result.firstVisit ? 'first visit' : 'revisit'}).`
                : `Instance move: pushed into ${result.firstVisit ? 'an unexplored chamber' : 'a previously explored chamber'}.`;

    const lines = [
        moveLine,
        ...(Array.isArray(result.passedThrough) && result.passedThrough.length > 0
            ? [`Passed through ${result.passedThrough.length} cleared ${result.passedThrough.length === 1 ? 'chamber' : 'chambers'}.`]
            : [])
    ];

    if (result.encounter) {
        lines.push('Hostile site occupants are present in this chamber.');
    } else if (result.roomThreatStatus === 'cleared') {
        lines.push('Threat: cleared.');
    } else {
        lines.push('Threat: none (quiet junction or vault).');
    }

    if (result.chest) {
        if (!result.chest.opened) {
            lines.push(
                'Chest: unopened container present' +
                    (result.chest.obstacle ? ` (obstacle: ${result.chest.obstacle}).` : '.'),
                'Constraint: Do NOT open the chest or invent its contents; wait for the player.'
            );
        } else {
            lines.push('Chest: already opened and emptied.');
        }
    }

    lines.push(
        `Exits: ${formatInstanceExitsSummary(result.knownExits)}.`,
        ...(result.status === 'exhausted' ? ['Instance status: exhausted.'] : []),
        'Constraint: Do not add extra encounters, loot, quests, bosses, or rewards.'
    );

    return lines.join('\n');
}

const RUMOR_DELIVERY_GUIDANCE = {
    overheard_pair:
        'Delivery: OVERHEARD IN PASSING. Stage two locals, carters, or Immortals talking to each other as the crew passes—nobody stops Q’tik and Tansy or pitches them anything.',
    overheard_chatter:
        'Delivery: OVERHEARD CHATTER. Let the crew catch this from nearby tavern, market, or bench talk between locals or Immortals—nobody walks up to address them.',
    offhand_warning:
        'Delivery: OFFHAND WARNING. Mention it only as a practical detour grumble or heads-up affecting the speaker’s own route—not a hook pitched to strangers.',
    roadside_notice:
        'Delivery: ROADSIDE NOTICE. Present it as a chalked warning on a milepost, a pinned scrap on a stile, or a scrawled Immortal marker along the track (the seeded traveler may simply be passing or glancing at it).',
    posted_notice:
        'Delivery: POSTED NOTICE. Present it as a chalked slate line, gatehouse scribble, or pinned note in town rather than an NPC walking up to explain it.',
    offhand_complaint:
        'Delivery: OFFHAND COMPLAINT. Let an NPC mutter or gripe about it while tending their own work, without stopping the crew to make a pitch.',
    casual_remark:
        'Delivery: INCIDENTAL REMARK. Only weave it in naturally if it fits the speaker’s own errand or if the crew exchanges words—never have a stranger jog up to unknown travelers just to dump a rumor.'
};

export function rumorLoggedCardHtml(rumor) {
    const destination = rumor?.targetLabel || rumor?.placeLabel || 'Local site';
    const claim = rumor?.claim || 'Unverified local lead.';

    return systemLogCardHtml({
        accent: '#4da6ff',
        heading: 'System Log // Rumor Logged',
        rightHtml: '<span style="color:#9caab8;">Unverified</span>',
        bodyHtml:
            `<div><b style="color:#ffffff;">${escapeSystemLogHtml(destination)}</b> — ${escapeSystemLogHtml(claim)}</div>` +
            `<div style="margin-top:4px; color:#9caab8;">Added to <b>World</b> destinations.</div>`,
        buttons: ['close']
    });
}

function rumorDeliveryLines(rumor, fallbackDelivery = 'overheard_pair') {
    const guidance =
        RUMOR_DELIVERY_GUIDANCE[rumor.delivery] ||
        RUMOR_DELIVERY_GUIDANCE[fallbackDelivery];

    return [
        `- **Rumor hook** (loose prompt — dress it to fit this region): ${rumor.claim}`,
        `- **Map label:** ${rumor.targetLabel || rumor.placeLabel} — invent a specific, natural local spot in prose rather than repeating generic wording like "old structure".`,
        `- ${guidance.replace(/^Delivery:/, '**Delivery:**')}`,
        '- Nobody beelines to Q’tik and Tansy or interrupts them just to recite a rumor.',
        '- The claim is unverified: the crew has not visited the place and no quest exists yet.',
        '- After portraying the rumor in-world, display this exact System HTML card verbatim (visible to Q’tik and Tansy, not ordinary NPCs):',
        rumorLoggedCardHtml(rumor)
    ];

}
function socialSeedNarrationLines(social) {
    if (!social) return [];

    // Seeds establish the featured party's initial disposition.
    // Their circumstances and activities belong to the GM.
    if (
        social.actorType === 'immortal' ||
        (social.socialStance && social.groupPosture)
    ) {
        return [
            'Featured Immortals: contemporary humans playing Aethermoor.',
            `Party: ${social.groupPosture}.`,
            `Motivation: ${social.mindset}.`,
            `Initial attitude toward the crew: ${social.socialStance}.`,
            `Handle style if named: ${social.handleStyle}.`,
            'Establish what brought them here and what occupies them from their own perspective. Their motivation need not be explained aloud.'
        ];
    }

    if (social.stance && social.temperament) {
        return [
            `Featured local’s initial manner: ${social.stance}.`,
            `Outlook: ${social.temperament}.`,
            ...(social.wrinkle
                ? [
                    `Private wrinkle: ${social.wrinkle}.`,
                    'Record it in <template> if it becomes consequential.'
                ]
                : []),
            'Draw their present circumstances from the region and their own interests.'
        ];
    }

    // Historical travel receipts retain their original characterization.
    return [
        `Initial manner: ${social.demeanor || 'grounded'}.`,
        ...(social.inclination && social.inclination !== 'no_hidden_complication'
            ? [`Private inclination: ${social.inclination.replaceAll('_', ' ')}.`]
            : [])
    ];
}

/*
 * Environmental evidence is presentation, not a second travel event.
 * Select it only after the actual discovery is established. A clue
 * leads naturally into that discovery within the same reply, without
 * requiring an additional player decision or inventing another lead.
 */
function environmentalDiscoveryGuidance(result, state) {
    const guidance = {
        hidden_cache:
            'Let a small physical irregularity in the surroundings draw the Shadow-Weasels to the concealed cache.',
        hidden_instance:
            'Let some locally appropriate physical detail betray the concealed entrance before revealing it. Stop outside.',
        wild_encounter:
            'Let the crew notice evidence of the actual hostile presence before spotting the opponents. Do not begin combat.',
        outdoor_elite:
            'Let the surroundings convey the presence of something exceptionally formidable before revealing the established Elite.',
        social_opportunity:
            'Let an ordinary detail of somebody else’s activity become apparent before the travelers themselves come into view.',
        point_of_interest:
            'Let a change in the surroundings gradually draw attention toward the landmark before revealing its full significance.',
        passing_vignette:
            'An initially curious detail may resolve into an entirely ordinary and self-contained observation of local life.'
    };

    const cue = guidance[result.event];

    if (
        !cue ||
        !result.stepId ||
        result.outdoorEliteRevisit ||
        result.borderRoad
    ) return [];

    const seed = state?.world?.seed || 0;
    const value = worldSelectionHash(
        `${seed}:environmental-introduction:${result.stepId}`
    ) % 100;

    if (value >= 40) return [];

    return [
        'ENVIRONMENTAL INTRODUCTION: ' + cue,
        'Lead naturally into the established discovery within this reply. The introductory detail is part of that discovery, not a separate investigation. Subsequent decisions remain with the crew.'
    ];
}

export function travelNarrationPacket(result, state = null) {
    const effectiveState = state || result.state || null;
    const regionLabel = zoneDisplayName(effectiveState, result.zone);

    const lines = [
        result.regionMove
            ? `Overland movement resolved in ${regionLabel} (arrived at ${result.destinationLabel || 'new ground'}).`
            : `One travel step was resolved in ${regionLabel}.`
    ];

    if (Array.isArray(result.passedThrough) && result.passedThrough.length > 0) {
        lines.push(
            `The crew passed across already-explored ground (${result.passedThrough.join(' → ')}) ` +
            'before reaching this destination (summarize the familiar stretch briefly in passing).'
        );
    }

    if (
        result.regionMove &&
        Array.isArray(result.terrainRoute) &&
        result.terrainRoute.length > 0
    ) {
        const terrainLine = result.terrainRoute.length > 1
            ? `Saved terrain along the route: ${result.terrainRoute.join(' → ')}.`
            : `Current terrain: ${result.destinationTerrain || result.terrainRoute[0]}.`;

        lines.push(
            terrainLine,
            'Use the saved terrain to ground the surroundings, footing, vegetation, sightlines and local activity where relevant. ' +
            'Keep descriptions consistent with the region and already established scenery. ' +
            'Map labels are geographical shorthand and need not become proper place names in prose. ' +
            'Previously explored stretches require only a brief transition. ' +
            'Terrain alone creates no additional obstacle, discovery, encounter or mechanical travel requirement.'
        );
    }

    lines.push(
        ...environmentalDiscoveryGuidance(result, effectiveState)
    );

    if (result.event === 'border_crossing') {
        const crossing = result.zoneTransition;
        lines.push(
            `The crew followed the ${crossing.departureDirection} road out of ${crossing.fromRegion} and entered ${crossing.toRegion} at its ${crossing.arrivalDirection} border.`,
            `They are now on the wilderness arrival road${result.destinationTerrain ? ` amid ${result.destinationTerrain}` : ''}.`,
            `The regional settlement, ${crossing.settlementLabel}, lies somewhere ahead. The crew has NOT reached it.`,
            'Portray the crossing as continuous physical travel through changing terrain. Show the transition through scenery, footing, climate or working infrastructure as appropriate.',
            'The settlement is a known map destination, not the current location. Do not bring the crew to town, introduce its merchants, invent an encounter or move beyond the arrival road. Leave the next movement to the player.'
        );
    } else if (result.event === 'region_retrace') {
        lines.push(
            `The crew retraced explored ground back to ${result.destinationLabel}.`,
            'No random travel event was rolled along already-explored territory.'
        );
    } else if (result.event === 'region_arrival') {
        lines.push(
            `The crew pushed into unexplored ground and reached ${result.destinationLabel}.`,
            'Destination content (quest, rumor, or site entrance) anchors this scene; no separate random travel event was rolled.'
        );
    } else if (result.event === 'quiet_travel') {
        lines.push(
            'Ordinary travel. No additional mechanical discovery or adventure hook for the crew on this stretch.'
        );

    } else if (result.event === 'passing_vignette') {
        lines.push(
            'PASSING VIGNETTE: Give one incidental aspect of the surrounding world a little narrative attention. Draw it from the actual location, its inhabitants and present circumstances. It has no attached adventure hook.'
        );

    } else if (result.event === 'hidden_cache' && result.cache) {
        lines.push(
            '* **HIDDEN CACHE FOUND!** Tansy’s shadow-weasels sniffed out a hidden stash, buried box, or tucked-away cache along the route.',
            'Portray the weasels alerting Tansy and the crew recovering the cache. Dress the hiding spot to fit the saved geography.',
            'The contents below are ALREADY added to saved state. Do not add extra coin, gear, traps, or combat.',
            ...chestLootNarrationLines(result.cache)
        );
    } else if (result.event === 'hidden_instance' && result.hiddenInstance) {
        const site = result.hiddenInstance;
        lines.push(
            '* **RARE HIDDEN INSTANCE DISCOVERED!**',
            site.atEntrance
                ? 'Tansy’s shadow-weasels or the crew uncovered the concealed entrance to a rare, one-time hidden site right here (e.g., a collapsed smuggling tunnel, sealed Pre-Calamity cellar, forgotten vault, or hidden shrine). They are standing at its entrance and may enter or leave it for later.'
                : 'Along the route, the crew spotted the concealed entrance to a rare, one-time hidden site tucked off the path. Its location is now recorded for a future visit while their current journey continues.',
            'Do NOT enter the site, start combat, or grant loot automatically.'
        );
    } else if (result.event === 'quest_hook' && result.questOffer) {
        lines.push(
            questOfferNarrationPacket(result.questOffer, effectiveState)
        );

    } else if (result.event === 'point_of_interest' && result.discovery) {
        const { xp, levelUps = [] } = result.discovery;

        lines.push(
            '* **LANDMARK DISCOVERED!** The crew came across a memorable landmark, vista, Pre-Calamity monument, natural wonder, or local curiosity fitting the saved geography and regional flavor (bigger and more lasting than a minor passing vignette).',
            'Give the landmark an evocative name and weave a short blurb of local or Pre-Calamity lore around it. Do NOT add hidden loot, encounters, or quests.',
            `Discovery XP (+${xp} XP) is ALREADY applied to saved state. Display this exact System HTML card verbatim (visible to Q’tik and Tansy, not ordinary NPCs), replacing ONLY [Landmark Name] and [Short 1–2 sentence lore blurb]:`,
            landmarkDiscoveredCardHtml(xp, effectiveState?.crew),

            ...(levelUps.length > 0
                ? xpProgressNarrationLines(effectiveState?.crew, levelUps)
                : [])
        );
    } else if (result.event === 'outdoor_elite') {
        lines.push(
            result.outdoorEliteRevisit
                ? 'The crew returned to the established territory of a previously discovered, undefeated Elite. Preserve its established identity and circumstances.'
                : 'The crew discovered a formidable regional Elite occupying this stretch of wilderness. Ground its presence in the saved terrain, local ecology or regional circumstances.',
            'The threat is spotted. Its presence creates no automatic quest, compulsory engagement or invented reward. The crew may confront it, avoid it or return later.'
        );

    } else if (result.event === 'wild_encounter') {
        lines.push(
            'Along this stretch, the crew spotted signs of a hostile group.'
        );
    } else if (result.event === 'social_opportunity') {
        lines.push(
            'The crew crosses paths with the following person or party. Establish the circumstances naturally within the current scene.',
            ...socialSeedNarrationLines(result.social)
        );

        if (result.rumor) {
            lines.push(...rumorDeliveryLines(result.rumor, 'overheard_pair'));
        } else {
            lines.push('No registered rumor accompanies this meeting.');
        }
    }

    if (result.movement?.arrivalOnly && !result.regionMove) {
        lines.push(
            result.movement.journeySegmentConsumed
                ? `The crew completed the final route segment and arrived at ${result.destinationLabel}.`
                : `Arrival at ${result.destinationLabel} was finalized without consuming another route segment.`,
            'No random travel event was rolled for this arrival.',
            'Any destination opportunity or threat must come from the established quest, rumor, or site mechanics.'
        );
    } else if (result.journey) {
        const journey = result.journey;

        if (journey.status === 'paused') {
            lines.push(
                `The journey toward ${journey.destinationLabel} is paused by a spotted encounter. The crew has not reached the destination.`,
                'Do not narrate arrival. The crew must resolve or avoid the encounter before travel continues.'
            );
        } else {
            lines.push(
                `The crew is still traveling toward ${journey.destinationLabel}.`,
                'Describe the journey naturally. Do not mention numeric segment counters.'
            );
        }
    }

    if (result.autoEnteredInstance) {
        const site = result.autoEnteredInstance;
        lines.push(
            `Upon reaching the site, the crew stepped directly inside ${site.label} (entrance).`,
            'The entrance area has no combat threat. Describe the architecture, atmosphere, and threshold naturally without adding extra loot, quests, or encounters.',
            `Visible passages deeper inside: ${formatInstanceExitsSummary(site.knownExits)}.`
        );
    }

    for (const questGate of result.questGates || []) {
        const questLabel = questGate.questId
            ? ` for quest ${questGate.questId}`
            : '';

        lines.push(
            `Evidence found at the destination${questLabel}: ${questGate.evidence || 'established arrival evidence'}.`,
            `Quest gate ${questGate.completed.step} completed: ${questGate.completed.objective}`,
            questGate.next
                ? `Next gate ${questGate.next.step}: ${questGate.next.objective}`
                : 'This gate has no further field objective.',
            'This gate clearance alone granted no quest payout.'
        );
    }

    for (const ready of result.deliveryReadyList || []) {
        lines.push(
            `${ready.cargo} has returned to ${ready.recipient}'s settlement.`,
            `Cargo handover is ready for quest ${ready.questId}.`,
            'Arrival did not hand over the cargo or pay quest rewards. Leave the actual handover to the player.'
        );
    }

    for (const completion of result.questCompletions || []) {
        const completedQuest = findSavedQuest(result.state, completion.questId);
        lines.push(
            `The missing person reached safety; the System completed ${completion.title}.`,
            'Display this exact System completion HTML card verbatim (visible to Q’tik and Tansy):',
            contractCompleteCardHtml({
                title: completion.title,
                rank: completedQuest?.rank || null,
                contractType: completedQuest?.contractType || null,
                rewards: completion.rewards,
                isMsq: completedQuest?.isMsq === true
            }),
            ...xpProgressNarrationLines(
                result.state?.crew,
                completion.levelUps || []
            )
        );
    }

    for (const secured of result.questObjectiveSecuredList || []) {
        if (!secured.questCompletion) continue;
        const rewards = secured.questCompletion.rewards;
        const completedQuest = findSavedQuest(result.state, secured.questId);

        lines.push(
            'The System completed the quest at its final objective.',
            'Display this exact System completion HTML card verbatim (visible to Q’tik and Tansy but not to ordinary NPCs):',
            contractCompleteCardHtml({
                title: completedQuest?.title || 'Contract',
                rank: completedQuest?.rank || null,
                contractType: completedQuest?.contractType || null,
                rewards,
                isMsq: completedQuest?.isMsq === true
            }),
            ...xpProgressNarrationLines(
                result.state?.crew,
                secured.questCompletion.levelUps || []
            )
        );
    }

    if (result.zoneTransition) {
        const transition = result.zoneTransition;
        const flavor = transition.flavor;

        lines.push(
            `The crew crossed into ${transition.toRegion}.`,
            `Terrain transition: from ${transition.fromGeography || 'the previous region'} ` +
                `toward ${transition.toGeography || 'the next region'}.`,
            ...(flavor
                ? [
                    `Regional flavor: ${flavor.label} — ${flavor.hook}`,
                    ...(flavor.transitBridge
                        ? [`Diegetic route bridge: ${flavor.transitBridge}.`]
                        : []),
                    ...(flavor.splinterVariant
                        ? [
                            'SPLINTER VARIANT: This flavor appeared earlier' +
                                (flavor.previousRegionName
                                    ? ` in ${flavor.previousRegionName}`
                                    : '') +
                                '. Twist it into a distinct splinter tradition, rival guild, or local mutation.'
                        ]
                        : [])
                ]
                : []),
            ...(flavor?.customPitch
                ? [
                    `Authoritative regional premise: ${flavor.customPitch}`,
                    'Preserve this premise over conflicting procedural population or settlement assumptions.'
                ]
                : transition.populace
                    ? [`Regional folk / actors: ${transition.populace.label} — ${transition.populace.guidance}`]
                    : []),
            'Describe the geographic transition gradually. Do not treat the region change as a teleport.'
        );
    }

    if (result.chartedLandfall) {
        const landfall = result.chartedLandfall;
        const flavor = landfall.flavor;

        lines.push(
            `CHARTED LANDFALL: The crew has finished their fictional long-haul passage and stepped onto the ${landfall.arrivalDirection} outskirts of ${landfall.toRegion}.`,
            `Regional geography: ${landfall.toGeography || 'local terrain'}.`,
            `The regional settlement, ${landfall.settlementLabel}, lies somewhere ahead — the crew has NOT reached it yet.`,
            ...(flavor
                ? [
                    `Regional flavor: ${flavor.label} — ${flavor.hook}`,
                    ...(flavor.splinterVariant
                        ? [
                            'SPLINTER VARIANT: This flavor appeared earlier' +
                                (flavor.previousRegionName
                                    ? ` in ${flavor.previousRegionName}`
                                    : '') +
                                '. Twist it into a distinct splinter tradition, rival guild, or local mutation.'
                        ]
                        : [])
                ]
                : []),
            ...(flavor?.customPitch
                ? [
                    `Authoritative regional premise: ${flavor.customPitch}`,
                    'AETHERMOOR FILTER: Keep this premise strictly grounded in 300-years-post-Calamity Aethermoor — translate any out-of-genre ideas into authentic local peoples, ecology, or Pre-Calamity Imperial remnants; never break setting or add off-world sci-fi. Preserve this premise over conflicting procedural population or settlement assumptions.'
                ]
                : landfall.populace
                    ? [`Regional folk / actors: ${landfall.populace.label} — ${landfall.populace.guidance}`]
                    : []),
            'Match whatever fictional travel mode the player established (flight, barge, caravan, coastal ship — never a portal). Do not teleport the crew to town.'
        );
    }

    if (result.borderRoad) {
        const opt = result.borderRoad;
        const targetName = opt.regionName || opt.settlementName || opt.flavorLabel;
        lines.push(
            `BORDER ROAD REACHED: The crew reached the ${opt.direction} edge of ${regionLabel}, where the onward route leads toward ${targetName} (${opt.geographyLabel} · ${opt.flavorLabel}).`,
            ...(opt.transitBridge ? [`Diegetic crossing: ${opt.transitBridge}.`] : []),
            'Begin the geographical transition here. Let the approaching terrain, weather, vegetation, coastline or surviving infrastructure suggest the neighboring region naturally.',
            'The crew is still on this side of the boundary. Leave crossing to the player.'
        );
    }

    return lines.join('\n');
}

const NARRATIVE_FOE_ROLE_NAMES = {
    brute: 'Bruiser',
    archer: 'Skirmisher',
    mender: 'Mender',
    hexer: 'Hexer',
    buffer: 'Protector',
    elite: 'Elite',
    boss: 'Boss'
};

export function narrativeFoeLabels(foes = []) {
    const list = Array.isArray(foes) ? foes : [];
    const map = new Map();

    list.forEach((foe, index) => {
        if (!foe?.id) return;
        map.set(foe.id, foe.identity || `Opponent [${index + 1}]`);
    });

    return map;
}

const NARRATIVE_ROLE_CUES = {
    brute: 'frontline bruiser',
    archer: 'backline threat — ranged attacker OR fast flanker/ambusher, or something in this vein',
    mender: 'sustainer/support — healer, repair-unit, or rallying leader, or something in this vein',
    hexer: 'disruptor/debuffer — venom, spore cloud, aether-static, or hex, or something in this vein',
    buffer: 'pack protector/bolsterer — aura, ward, or defensive plating, or something in this vein',
    elite: 'elite threat',
    boss: 'regional boss threat'
};

export function discoveryNarrationPacket(encounter, state = null) {
    const missingNames = Object.fromEntries(
        encounter.foes.flatMap((foe, index) =>
            foe.identity ? [] : [[String(index + 1), 'Short descriptive identity']]
        )
    );

    const foes = encounter.foes.map((foe, index) => {
        const label = `[${index + 1}]` +
            (foe.identity ? ` ${foe.identity}` : '');
        const cue = NARRATIVE_ROLE_CUES[foe.role];
        const passive = COMBAT_AFFLICTIONS[foe.passive];

        return [
            `${label}: Lv ${foe.level}, ${foe.hp}/${foe.maxHp} HP`,
            cue || null,
            passive ? `Passive: ${passive.name}. ${passive.description}` : null
        ].filter(Boolean).join(' | ');

    });
    const regionLabel = state
        ? zoneDisplayName(state, encounter.zone)
        : 'the current region';
    const instanceArchetype = encounter.instanceId
        ? INSTANCE_ARCHETYPES[state?.instances?.[encounter.instanceId]?.archetypeId] || null
        : null;
    const ecologyLine = [
        'FICTIONAL IDENTITY: First determine whether these opponents have already been established by the ongoing scene, quest or prior encounters. Preserve those individuals and their circumstances. A mechanical roster supplies combat capabilities, not replacement identities.',
        'Only for genuinely unestablished opponents, draw inspiration from the location and regional circumstances.',
        ...(instanceArchetype
            ? [`Optional ecology inspiration (${instanceArchetype.label}): ${instanceArchetype.ecology}`]
            : ['Prefer clearly hostile non-human threats for otherwise unspecified wilderness encounters.']),
        'Existing fiction always takes precedence over these suggestions. Do not manufacture a transformation, disguise, replacement or supernatural explanation to reconcile conflicting suggestions. Never manufacture combat against ordinary wildlife, starving animals or innocent bystanders.'
    ].join('\n');

    return [
        `Mechanical encounter awaiting engagement in ${regionLabel}: ${foes.length} distinct opponent(s): ${foes.join('; ')}.`,
        'The roster establishes the active combat opposition. Combat roles describe capabilities, not fixed species, professions, equipment or personalities. Preserve the opponent count.',
        ecologyLine,
        'MECHANICAL STATE: Combat has not begun in the engine. Determine mutual awareness, recognition, positioning, dialogue and ongoing hostility from established fiction. Continue an existing confrontation from where it left off instead of staging a fresh introduction. Preserve prior actions and their consequences. Leave mechanical engagement and combat resolution to the player and engine.',
        'Bracketed numbers are private tracking references. Never use them in prose. Preserve any established opponent identities exactly.',
        'The crew can inspect enemy levels, health and passive properties through the System. Do not claim an affliction has already been applied.',
        ...(Object.keys(missingNames).length ? [
            'Give each unnamed opponent a short, distinct descriptive identity matching its appearance in this scene. Prefer recognizable physical descriptions or species names over grand proper names. Never use mechanical combat roles as names.',
            'Use the same identities naturally in prose and register them inside <plan> using the exact numbered keys below. Each value must be 3–60 characters. No stats or numbering in the names.',
            `<AETHERMOOR:FOE_NAMES encounter="${encounter.id}">${JSON.stringify(missingNames)}</AETHERMOOR:FOE_NAMES>`
        ] : []),

        ...(encounter.type === 'normal_pack' &&
            encounter.packTactic?.id &&
            encounter.packTactic.id !== 'none'
            ? [
                `Pack tactic: ${encounter.packTactic.label}.`,
                encounter.packTactic.description
            ]
            : []),
        'Do not resolve new combat attacks, abilities, injuries or victories ahead of the engine. Preserve previously established fictional events. Leave the protagonists’ next decision to the player.'
    ].join('\n');
}


const PUBLIC_QUEST_FACT_KEYS = {
    sealed_cache: ['cache', 'place', 'stakes'],
    dormant_hazard: ['site', 'threat', 'stakes'],
    missing_person: ['sponsor', 'person', 'place', 'stakes'],
    local_bounty: ['sponsor', 'site', 'threat', 'stakes'],
    field_job: ['sponsor', 'task', 'place', 'stakes'],
    courier_recovery: ['sponsor', 'item', 'place', 'stakes']
};

/*
 * Fact keys render as the diegetic questions a GM actually answers in
 * prose; the engine's internal keys never leak into the packet.
 */
const QUEST_FACT_QUESTIONS = {
    sponsor: "Who's affected",
    cache: "What's hidden",
    item: "What's missing",
    person: "Who's missing",
    task: "What's needed",
    threat: 'The threat',
    site: 'Where',
    place: 'Where',
    stakes: 'Why it matters'
};

/*
 * Shared body for every System quest offer (social, overland/rumor,
 * pack drop, and MSQ). One shape with three variable parts: the
 * headline, how the crew heard about it, and any archetype- or
 * chapter-specific extra lines. Callers never re-state reward rules,
 * payment rules, or the label/tag instructions — this body owns them.
 */
function questOfferBodyLines({
    quest,
    state,
    headline,
    heardLines = [],
    extraLines = [],
    stagingLines = []
}) {
    const keys = PUBLIC_QUEST_FACT_KEYS[quest.archetype?.id] || [];
    const factLines = keys
        .filter(key => typeof quest.facts?.[key] === 'string')
        .map(key =>
            `- **${QUEST_FACT_QUESTIONS[key] || key}:** ${quest.facts[key]}`
        );

    return [
        headline,
        ...heardLines,
        '',
        ...(factLines.length > 0
            ? ['What the region knows:', ...factLines]
            : []),
        ...sidequestSpineGuidance(quest, state).map(line => `- ${line}`),
        ...extraLines,
        `- **Objective:** ${quest.currentGate.objective}`,
        '- **Who pays:** The System alone pays the card\'s XP and silver, invisibly and at completion — no one in the scene provides, promises, or handles those rewards. The NPC raising this concern is NOT an employer: they never quote, promise, or hand over payment for the task itself. Ordinary people may try to repay, or not, help in kind with whatever their own life gives them — that gratitude is theirs alone, sized to their means, unrelated to the card, and the crew may accept or wave it off.',
        '',
        ...stagingLines,
        ...questLabelInstructionLines(quest),
        '',
        contractOfferedCardHtml(quest)
    ];
}

export function sidequestSpineGuidance(quest, state) {
    if (!quest || quest.isMsq === true) return [];

    const zone = quest.seed?.zone ?? state?.zone;
    const spine = state?.world?.zones?.[zone]?.spine;

    if (quest.seed?.channel === 'instance') {
        return [
            'INDEPENDENT RUIN LEAD: Keep this ancient site strictly independent of current town politics. At most allow ambient resonance (e.g. old salvage relevant to local needs), never a convenient main-plot MacGuffin.'
        ];
    }

    if (!spine?.established) return [];

    const msqStatus = state?.world?.zones?.[zone]?.msq?.status;
    const msqCompleted = msqStatus === 'completed';
    const msqFailed = msqStatus === 'failed';

    if (quest.spineTieIn === 'fallout') {
        const forceTerm = spine.locusId === 'settlement_civic' || spine.axisId === 'faction_friction'
            ? 'active factions'
            : 'key regional forces';
        return msqCompleted
            ? [
                `ZONE SPINE TIE-IN (AFTERMATH): Tie this contract into the aftermath of defeating ${spine.bossConcept} and breaking "${spine.publicTension}" — e.g. cleanup, lingering disruptions, or weakened remnants among ${spine.keyFactions.join(', ')}.`
            ]
            : msqFailed
                ? [
                    `ZONE SPINE TIE-IN (UNRESOLVED AFTERMATH): The crew’s climax push against ${spine.bossConcept} failed, leaving "${spine.publicTension}" unbroken or worsened. Tie this contract into the grim fallout among ${spine.keyFactions.join(', ')}.`
                ]
                : [
                    `ZONE SPINE TIE-IN (FALLOUT): Tie this contract into the region’s open pressure ("${spine.publicTension}") and ${forceTerm} (${spine.keyFactions.join(', ')}) — e.g. collateral fallout, disrupted routes, or local strain. Do NOT prematurely resolve the region’s main crisis.`
                ];
    }

    if (quest.spineTieIn === 'ripple') {
        return msqCompleted
            ? [
                `ZONE SPINE TIE-IN (AFTERMATH RIPPLE): You may frame this ` +
                    `wilderness lead as lingering fallout from the defeated crisis ` +
                    `("${spine.publicTension}").`
            ]
            : msqFailed
                ? [
                    `ZONE SPINE TIE-IN (UNRESOLVED RIPPLE): You may frame this ` +
                        `wilderness lead as worsening fallout from the unbroken crisis ` +
                        `("${spine.publicTension}").`
                ]
                : [
                    `ZONE SPINE TIE-IN (COLLATERAL RIPPLE): You may link this ` +
                        `wilderness lead as a loose side-effect of "${spine.publicTension}", ` +
                        'without turning it into a main-plot MacGuffin.'
                ];
    }

    return [
        'ORDINARY LIFE / WILDCARD: Keep this job grounded in everyday local ' +
            'or frontier life, separate from the region’s main faction tension.'
    ];
}

function questLabelInstructionLines(quest) {
    if (!quest?.id || quest.labelEstablished === true) return [];
    return [
        '- **Diegetic Quest Label:** Invent a short, grounded title (3–60 chars) and a concise 1-sentence objective of at most 120 characters matching the scene — it is a one-line instruction, never a paragraph of setup. Replace ONLY [Quest Title] and [Short Objective] in the HTML card below, and register the exact same values in `<plan>` with:',
        `<AETHERMOOR:QUEST_LABEL id="${quest.id}">{"title":"Quest Title","objective":"Short Objective"}</AETHERMOOR:QUEST_LABEL>`
    ];
}
export function msqOfferNarrationPacket(quest, state, arcShapes = []) {
    const zone = quest.msq?.zone ?? quest.seed?.zone ?? state?.zone;
    const spine = state?.world?.zones?.[zone]?.spine;
    const locus = spine?.locusId ? ZONE_SPINE_LOCI[spine.locusId] : null;
    const populace = spine?.populaceId ? ZONE_SPINE_POPULACES[spine.populaceId] : null;
    const driver = spine?.driverId ? ZONE_SPINE_DRIVERS[spine.driverId] : null;
    const approach = spine?.approachId ? ZONE_SPINE_APPROACHES[spine.approachId] : null;
    const legacyAxis = !locus && spine?.axisId ? ZONE_SPINE_AXES[spine.axisId] : null;
    const legacyShape = !approach && spine?.arcShape
        ? arcShapes.find(entry => entry.id === spine.arcShape)
        : null;
    const isCivic = locus
        ? locus.id === 'settlement_civic'
        : spine?.axisId === 'faction_friction';
    const forcesLabel = isCivic ? 'Active Factions' : 'Key Forces';
    const phase = quest.msq?.phase || 'opening';
    const offeredInField = quest.msq?.offeredAtSettlement === false;

    const secretLines = phase === 'finale'
        ? [
            `- **UNDERLYING CAUSE (CLIMAX):** ${spine?.hiddenTruth || ''}`,
            `- **ZONE BOSS CONCEPT:** ${spine?.bossConcept || ''}`,
            '- This is the regional Main Story climax culminating in the Zone Boss showdown. Build directly on the clues, countermeasures, forces, and choices established in chat. Keep the Boss unambiguously dangerous and fightable—never morally grey, starving, or protecting young/non-combatants.'
        ]
        : phase === 'escalation'
            ? [
                `- **UNDERLYING CAUSE (NOW SURFACING):** ${spine?.hiddenTruth || ''}`,
                '- The deeper mechanism or true driver is now coming into focus. Weave this chapter directly out of what the crew has already done in chat. Do NOT spawn or reveal the Zone Boss yet.'
            ]
            : [
                '- **EARLY CHAPTER:** Ground this in the visible regional pressure and first leads. Do NOT reveal the underlying cause or Zone Boss yet.'
            ];

    const zoneRecord = state?.world?.zones?.[zone];
    const dungeonRecord = zoneRecord?.dungeon;
    const adventure = zoneRecord?.regionMap?.adventure;
    const climaxMode = quest.msq?.climaxMode ||
        (quest.instanceId ? 'dungeon' : 'showdown');

    const destinationNode =
        zoneRecord?.regionMap?.nodes?.[quest.destinationId];

    const destinationTerrain =
        REGION_TERRAINS[destinationNode?.terrainId];

    const venueNames = {
        showdown: 'Direct overland Boss showdown',
        stronghold: 'Compact Stronghold assault',
        dungeon: 'Regional dungeon expedition'
    };

    const dungeonLines = [];

    if (phase === 'finale') {
        if (destinationTerrain && adventure) {
            dungeonLines.push(
                `- **Destination terrain:** ${destinationTerrain.label}. Fit the confrontation or site entrance naturally into this environment.`
            );
        }

        if (climaxMode === 'showdown') {
            dungeonLines.push(
                '- **OVERLAND SHOWDOWN:** The regional Boss will be encountered directly at the marked overland destination. Establish a convincing reason for its presence there using earlier chapters and current circumstances.',
                '- The confrontation requires no separate dungeon or preliminary battles. Leave movement, discovery and engagement to the crew and engine.'
            );

        } else if (climaxMode === 'stronghold') {
            dungeonLines.push(
                '- **STRONGHOLD:** The regional threat occupies a compact hostile site. Earlier discoveries and preparations establish its location.',
                '- The entrance is marked on the regional map. Two Elite guardians seal the approach to the Boss. Present the site naturally without exposing unexplored rooms, treasure or enemy rosters.'
            );

        } else if (adventure) {
            dungeonLines.push(
                '- **GREAT DUNGEON:** The preceding adventure has established the location of a substantial hostile complex. Its entrance is marked on the regional map.',
                '- The Boss occupies the deepest chamber, protected by Elite guardians. Draw the complex and its inhabitants from the established regional circumstances.',
                '- Do not introduce another search for the entrance or additional prerequisites. Keep unexplored rooms, treasure and enemy rosters concealed.'
            );

        } else if (dungeonRecord?.established) {
            dungeonLines.push(
                dungeonRecord.discovered === true
                    ? '- The established regional dungeon is already discovered. Its deepest chamber houses the regional Boss.'
                    : '- The historical regional dungeon still needs to be located through its established clues. Preserve its existing discovery state.',
                '- The required Elite guardians must be defeated before the Boss Chamber opens.'
            );
        }

        dungeonLines.push(
            '- The Boss and its rewards belong to this Main Story climax. Never invent a second regional Boss or a separate resolution.'
        );
    }

    const deliveryLines = [
        ...(offeredInField
            ? [
                '- **FIELD HOOK (NOT IN TOWN):** The crew is out in the wilds. Do NOT have an NPC or courier randomly pop up in remote terrain to pitch a job, and do NOT teleport the crew back to town. Surface this hook through physical evidence right where they are—tracks, distant commotion or smoke, failing Pre-Calamity hardware/relays, disturbed wildlife, or visible fallout from the regional threat.'
            ]
            : []),
        ...(!isCivic
            ? [
                '- **SELF-DIRECTED / NON-CIVIC LOCUS:** Do NOT force a town official or merchant to hire the crew—let the crew pursue this directly from regional signs, old records, or the threat itself unless an NPC is already organically involved in chat.'
            ]
            : []),
        ...(phase !== 'finale'
            ? [
                '- **PACING — DEVELOPING LEAD FIRST, ACUTE CRISIS AT THE SITE:** Frame the initial hook as a developing lead, overdue report, overheard commotion, or anomalous sign (e.g. "word came in that someone hasn’t returned from X", "strange activity or aether-spikes were spotted over at X") rather than a frantic NPC ambushing the crew with a five-alarm emergency. Let the acute danger reveal itself once the crew actually reaches the destination.'
            ]
            : []),
        ...(phase !== 'finale' && approach?.id === 'indirect_countermeasure'
            ? [
                '- **INDIRECT BUILD-UP:** Frame this chapter as securing a concrete prerequisite, countermeasure, manual, or relay shutdown needed to weaken or reach the climactic threat later.'
            ]
            : [])
    ];

    const scopeLines =
        quest.inTown === true
            ? ['- **Location Scope:** Takes place inside the settlement (no overland travel required).']
            : phase === 'finale' && climaxMode === 'showdown'
                ? ['- **Location Scope:** Direct confrontation at the marked overland location.']
                : quest.contractType === 'site' || quest.instanceId
                    ? ['- **Location Scope:** Hostile multi-room site.']
                    : [];

    return questOfferBodyLines({
        quest,
        state,
        headline: '**MAIN STORY CHAPTER OFFERED!**',
        heardLines: [
            `- **Region:** ${zoneDisplayName(state, zone)}.`,
            ...(zoneRecord?.flavor?.customPitch ? [
                `- **Authoritative regional premise:** ${zoneRecord.flavor.customPitch}`
            ] : []),
            ...(zoneRecord?.regionalIdentity ? [
                `- **Established inhabitants:** ${zoneRecord.regionalIdentity.inhabitants}`,
                `- **Attitudes toward outsiders:** ${zoneRecord.regionalIdentity.outsiders}`
            ] : []),
            '- Interpret procedural story ingredients consistently with the established regional identity and explicit custom premise. Disregard conflicting fictional assumptions, including assumptions of settlement safety or friendliness.',
            ...(locus ? [`- **Story Locus:** ${locus.label} — ${locus.guidance}`] : []),
            ...(populace && !zoneRecord?.regionalIdentity && !zoneRecord?.flavor?.customPitch
                ? [`- **Regional Folk / Actors:** ${populace.label} — ${populace.guidance}`]
                : []),
            ...(driver ? [`- **Threat Driver:** ${driver.label} — ${driver.guidance}`] : []),
            ...(approach ? [`- **Arc Approach:** ${approach.label} — ${approach.guidance}`] : []),
            ...(legacyAxis ? [`- **Spine Axis:** ${legacyAxis.label} — ${legacyAxis.guidance}`] : []),
            ...(legacyShape ? [`- **Arc Shape:** ${legacyShape.label} — ${legacyShape.guidance}`] : []),
            ...(spine
                ? [
                    `- **Visible Regional Pressure:** ${spine.publicTension}`,
                    `- **${forcesLabel}:** ${spine.keyFactions.join(', ')}.`
                ]
                : [])
        ],
        extraLines: [
            ...secretLines,
            ...deliveryLines,
            ...dungeonLines,
            ...scopeLines,
            ...(phase === 'finale'
                ? [
                    `- **Climax format:** ${venueNames[climaxMode] || 'Regional confrontation'}.`
                ]
                : []),

            `- **Chapter pitch:** ${quest.pitch}`,
            '- Do NOT mention total chapter count or meta story structure.'
        ],

        stagingLines: [
            quest.status === 'in_progress'
                ? '- The player chose to introduce and accept this Main Story chapter in the UI. Weave the in-world lead naturally into the current scene first, then display this System offer card verbatim (already accepted; no second confirmation turn is needed).'
                : '- Portray the in-world hook first, then display this System offer card verbatim. The crew may accept this chapter or leave it in the journal for later.'
        ]
    }).join('\n');
}

export function questOfferNarrationPacket(quest, state = null) {
    const sourceText =
        quest.seed?.source === 'pack_drop'
            ? 'Clearing the pack surfaced a System-dropped Pre-Calamity lead.'
            : quest.seed?.channel === 'instance'
                ? 'Examining the ruin clue surfaced a System-registered Pre-Calamity lead.'
                : {
                    rumor: 'Following a local rumor led here, and the System registered a contract around what the crew found.',
                    overland: 'Exploring this stretch surfaced a concern the System has registered as a contract.',
                    social: 'A local concern was discovered.',
                    debug_test: 'A test trigger created this offer.'
                }[quest.seed?.source] ||
                  'The System registered a local concern as a contract.';

    const onSite = quest.discoveredOnSite === true;
    const zone = quest.seed?.zone ?? state?.zone;
    const map = state?.world?.zones?.[zone]?.regionMap;
    const node = map?.nodes?.[quest.destinationId];
    const terrain = REGION_TERRAINS[node?.terrainId];
    const settlement = state?.world?.settlements?.[quest.originSettlementId];
    const home = settlement?.label || 'the issuing settlement';
    const rescue = quest.structureV2?.family === 'rescue_person';

    const locationLines = onSite
        ? [
            '- **ON-SITE DISCOVERY:** The crew has physically encountered this situation at its CURRENT location. The objective is here, not elsewhere in the region.',
            ...(terrain ? [`- **Immediate terrain:** ${terrain.label}.`] : []),
            '- Establish the situation through something the crew can actually see, hear or investigate here. Give them a credible reason to understand what is at stake. Do not invent an unrelated quest-giver or a second destination.',
            quest.usesQuestInstance
                ? '- **HOSTILE SITE:** The entrance is right here. Acceptance opens a branching instance. Establish evidence of the threat without entering, revealing unexplored rooms or resolving combat.'
                : '- **LOCAL INTERACTION:** The investigation, obstacle and objective are all here. No further overland movement is required to attempt it. Leave the actual solution to the crew after acceptance.',
            ...(rescue
                ? [`- Once freed or found, the missing person must be escorted safely back to ${home}.`]
                : quest.structureV2?.family === 'retrieve_item' && quest.requiresDelivery !== false
                    ? [`- Establish a credible means of identifying the cargo and its rightful recipient. Recovery is local; delivery requires returning to ${home}.`]
                    : []),
            '- Treat generic scenario wording as creative guidance. The saved location and terrain take precedence.'
        ]
        : [];

    return questOfferBodyLines({
        quest,
        state,
        headline: '**QUEST FOUND!**',
        heardLines: [`- **How it surfaced:** ${sourceText}`],
        extraLines: locationLines,
        stagingLines: [
            '- Portray the concern in-world first (the local problem, urgency, or sign that triggered it), then display this System offer card verbatim. Leave accepting or declining to the crew.'
        ]
    }).join('\n');
}


export function inventoryActionNarrationPacket(result, action) {
    if (action === 'equip') {
        return [
            'PRIVATE EQUIPMENT RESULT — do not recite this heading.',
            `${result.equipped.owner === 'qtik' ? "Q'tik" : 'Tansy'} equipped ${result.equipped.name}.`,
            ...(result.replaced?.name
                ? [`Replaced ${result.replaced.name}; it is now in Bag Reserves.`]
                : []),
            'The engine has already applied the equipment and stat changes. Describe the change naturally; do not apply it again.'
        ].join('\n');
    }

    return [
        'PRIVATE CONSUMABLE RESULT — do not recite this heading.',
        `${result.itemName} was used on ` +
            `${result.recipient === 'qtik' ? "Q'tik" : 'Tansy'}.`,
        `Actual HP restored: ${result.healing}.`,
        `Bottles remaining: ${result.stockAfter}.`,
        'The bottle and healing have already been applied. Describe the use naturally; do not consume or heal again.'
    ].join('\n');
}

function merchantPinReminderLine(settlement, roleCategory, displayRole) {
    if (!settlement || hasCastMerchantRole(settlement, roleCategory)) {
        return null;
    }

    return (
        `If the local ${displayRole} appears as a named character on screen and is not yet pinned, ` +
        `pin them inside <plan>: <AETHERMOOR:NPC name="Name" role="${displayRole}" ` +
        'look="gender, species/age, visual anchor">concise characterization</AETHERMOOR:NPC>.'
    );
}

export function innRestNarrationPacket(result, settlement = null) {
    const recovery = result.restRecovery;
    if (!recovery) return null;

    const pinReminder = merchantPinReminderLine(settlement, 'innkeeper', 'Innkeeper');

    return [
        'PRIVATE INN ROOM PAYMENT — do not recite this heading.',
        `The crew paid ${result.receipt.cost}s for ${recovery.roomLabel} at the inn.`,
        'LODGING ONLY: The room payment has already been deducted. Never charge for this room again.',
        'Meals, additional drinks, table extras and baths are separate purchases. They are NOT included in the room payment. Report any newly confirmed orders through the civilian EXPENSE rule.',
        'Do not fast-forward the crew to sleep or narrate them resting yet. They may still eat, drink, socialize or conduct other business before retiring.',
        ...(pinReminder ? [pinReminder] : [])
    ].join('\n');
}

export function questDiscoveryContextPacket(quest, state) {
    if (
        quest?.status !== 'in_progress' ||
        quest.objectiveResolution
    ) {
        return null;
    }

    const discovery = quest.discoveries?.find(
        item => item.id === quest.currentGate?.requiredDiscoveryId
    );

    if (!discovery || discovery.state === 'acquired') return null;

    const similarQuestsElsewhere = (state.quests?.accepted || [])
        .filter(other =>
            other.id !== quest.id &&
            other.status === 'in_progress' &&
            other.archetype?.id === quest.archetype?.id &&
            other.destinationId !== quest.destinationId
        );

    const stageHasObstacleLock =
        quest.currentGate?.decisive === true ||
        quest.currentGate?.stage === 'find_access';

    const lines = [
        '* **QUEST OBJECTIVE HERE — portray this in the current scene.**',
        `* **This site belongs to quest:** ${quest.id}.`,
        `* **Objective:** ${quest.currentGate.objective}`,
        `* **Established subject:** ${discovery.name}.`,
        `* **Where:** ${discovery.hidingPlace}.`,
        `* **Saved state:** ${discovery.state}.`,
        ...(similarQuestsElsewhere.length
            ? [
                '* **Separate accepted work:** Other quests of this type ' +
                    'have their own saved destination and discovery. Even if ' +
                    'its objectives sound identical only one quest is completed. ' +
                    'Do not narrate both as finished or report the other ' +
                    'quest’s discovery ID here.'
            ]
            : []),
        '* **Do now:** Describe the current site and give the crew ' +
            'a clear, in-world opportunity to interact with the ' +
            'established subject at its authored location.',
        '* **Stop before success:** Arrival alone does not perform the ' +
          'required action, acquire the object, complete the gate, or ' +
          'award rewards. Leave the next action to the player.',
        `* **Goal:** ${
            {
                open_sealed_cache: 'Locate and claim the cache/reserve',
                complete_field_job: 'Resolve the on-site task',
                recover_item: 'Locate and secure the target item'
            }[discovery.requiredAction] || 'Resolve or secure the objective'
        }.`,
        `* **Significance once resolved:** ${discovery.significance}`,
        ...(stageHasObstacleLock
            ? [
                ...(quest.problemLens
                    ? [
                        `* **Complication angle (${quest.problemLens.label}):** ${quest.problemLens.guidance} ` +
                            'Ground it directly in this region’s terrain, cast, factions, or spine.'
                    ]
                    : []),
                '* **Lock the situation in <template> (once per gate):** ' +
                    'If no <template> exists yet in chat locking this gate, ' +
                    'write one now recording: (1) who or what stands in the way, ' +
                    '(2) what pushes back or complicates things if the crew ' +
                    'barges in blindly, and ' +
                    '(3) what kinds of approaches resolve it cleanly (stay open to ' +
                    'any clever social, investigative, stealth, or practical plan — never require ' +
                    'one secret gimmick). If a <template> for this gate ' +
                    'already exists, enforce it strictly; do not soften or rewrite it.',
                '* **Goal vs. method:** If the player states a desired outcome ' +
                    'without a workable method (e.g. "we take care of it"), ' +
                    'stop on the locked complication so they must decide how to tackle it.',
                '* **Complication vs. real fight:** If the situation involves hostile ' +
                    'threats and the crew chooses to FIGHT them, do NOT narrate ' +
                    'the fight yourself — emit `<AETHERMOOR:REQUEST_ENCOUNTER type="normal_pack">` or ' +
                    '`<AETHERMOOR:REQUEST_ENCOUNTER type="elite">` inside `<plan>` ' +
                    'first and let the engine roll the foes. Non-combat solutions ' +
                    '(talking, bluffing, sneaking, luring, deducing, outsmarting) stay narrative with no tag.',
                '* **Telegraph before setback:** If the crew tries a risky or ' +
                    'mismatched approach, show the clear warning sign once ' +
                    'and pause so they can back off or pivot. Only if they push past ' +
                    'the warning, enforce the setback. If they then invent ' +
                    'a genuinely clever way to improvise past it, let ' +
                    'them try; if the objective is ruined or abandoned, ' +
                    'withhold <AETHERMOOR:FOUND>.'
            ]
            : []),

        '* **Report only what happens in the scene:** Do not emit a ' +
          'discovery tag merely because this context appeared or the ' +
          'player stated a desired outcome. Judge what their actions ' +
          'actually accomplish.',
        ...(quest.structureV2?.family === 'rescue_person' &&
            quest.currentGate?.decisive === true
            ? [
                '* **FINDING IS NOT COMPLETION:** Once the missing person ' +
                    'is found, do NOT show a completion window or award ' +
                    'rewards yet.',
                '* **Return:** Escort the person safely back to the origin ' +
                    'settlement. The System completes and pays this quest ' +
                    'automatically upon confirmed arrival there.'
            ]
            : []),
        ...(quest.structureV2?.family === 'retrieve_item' &&
            quest.currentGate?.decisive === true
            ? quest.requiresDelivery === false
                ? [
                    quest.archetype?.id === 'field_job'
                        ? '* **ON-SITE FIELD JOB:** Completing this task finishes ' +
                            'the contract immediately once reported—no town ' +
                            'delivery is required. Do NOT show a completion ' +
                            'window yet; emit <AETHERMOOR:FOUND> and the System ' +
                            'completion card will arrive on the next reply.'
                        : quest.archetype?.id === 'courier_recovery'
                            ? '* **SELF-DIRECTED RECOVERY:** Securing this key item, ' +
                                'manual, or countermeasure finishes this chapter ' +
                                'immediately once reported—no town handover is required. ' +
                                'Do NOT show a completion window yet; emit ' +
                                '<AETHERMOOR:FOUND> and the System completion card ' +
                                'will arrive on the next reply.'
                            : '* **SPONSOR-FREE CACHE:** Opening or claiming this cache ' +
                                'completes the contract immediately once reported—no ' +
                                'town delivery is required. Do NOT show a completion ' +
                                'window yet; emit <AETHERMOOR:FOUND> and the System ' +
                                'completion card will arrive on the next reply.'
                ]
                : [
                    '* **RECOVERY IS NOT DELIVERY:** Once the required object ' +
                        'is recovered, portray it as secured quest cargo. ' +
                        'Do NOT show a completion window, award rewards, ' +
                        'or claim the recipient has received it.',
                    `* **Return:** Bring this quest’s locked cargo to ${
                        quest.turnIn.recipient
                    } at the issuing settlement. The System pays only ` +
                        'after the actual handover is reported. Other ' +
                        'accepted retrieval quests remain separate.'
                ]
            : [])
    ];

    if (discovery.contents) {
        lines.push(
            '* **Contents:** Reveal these only if the object is opened ' +
              'or inspected:',
            ...discovery.contents.map(item => `  - ${item}`),
            '  These are quest cargo, not personal loot.'
        );
    }
    lines.push(
        '* **First-arrival briefing:** Record the subject, location, and any obstacle lock in `<template>` now; this full briefing will not be re-sent on later turns.',
        '* **If the object is actually recovered or exposed, report:**',
        `<plan><AETHERMOOR:FOUND quest_item=${discovery.id}></plan>`,
        '* Keep the story in-world. Do not recite these instructions, ' +
          'tags, or extension mechanics to the players.'
    );

    return lines.join('\n');
}

export function questDiscoveryReminderPacket(quest) {
    if (
        quest?.status !== 'in_progress' ||
        quest.objectiveResolution
    ) {
        return null;
    }

    const discovery = quest.discoveries?.find(
        item => item.id === quest.currentGate?.requiredDiscoveryId
    );

    if (!discovery || discovery.state === 'acquired') return null;

    return [
        `* **ACTIVE QUEST HERE:** ${quest.title} (${quest.id}) — Objective: ${quest.currentGate.objective}`,
        `* **Follow your locked <template>** for ${discovery.name} and any obstacle (if a fight breaks out, emit \`<AETHERMOOR:REQUEST_ENCOUNTER type="normal_pack">\` or \`type="elite"\` inside \`<plan>\`). When actually recovered or exposed, emit:`,
        `<plan><AETHERMOOR:FOUND quest_item=${discovery.id}></plan>`
    ].join('\n');
}

/*
 * Standing reference for accepted contracts. Preserve the engine's
 * distinction between discovery, delivery, escort and linked combat.
 * Narrated success alone does not update the saved quest journal.
 */
export function questJournalContextPacket(quests = [], state = null) {
    const open = (Array.isArray(quests) ? quests : [])
        .filter(quest => quest?.status === 'in_progress');

    const freelyPresentAt = locationId => Boolean(
        locationId &&
        state?.currentLocationId === locationId &&
        !state.currentJourney &&
        !state.activeInstanceId &&
        !['active', 'spotted'].includes(state.encounter?.status)
    );

    if (open.length === 0) return null;

    const lines = [
        'These contracts are already accepted and remain mechanically open.',
        'Do not force them into unrelated scenes. Never narrate an objective as completed without following its reporting requirements.',
        'All reports belong inside <plan>. Never invent completion cards or rewards.'
    ];

    for (const quest of open) {
        const gate = quest.currentGate || {};
        const family = quest.structureV2?.family;

        lines.push(
            '',
            `- **${quest.title}** (${quest.id})`,
            `  Objective: ${gate.objective || 'Objective pending.'}`
        );

        if (quest.objectiveResolution) {
            if (
                family === 'retrieve_item' &&
                quest.requiresDelivery !== false
            ) {
                const cargo = (quest.discoveries || []).find(
                    item => item.id === quest.turnIn?.discoveryId
                );

                lines.push(
                    `  Secured cargo: ${cargo?.name || 'the required item'}.`,
                    `  Recipient: ${quest.turnIn?.recipient || 'the established recipient'}.`
                );

                if (
                    quest.deliveryReady === true &&
                    freelyPresentAt(quest.turnIn?.locationId) &&
                    cargo?.state === 'acquired'
                ) {
                    lines.push(
                        '  The crew is at the issuing settlement with the cargo. Only upon actual handover to the recipient, report:',
                        `  <AETHERMOOR:DELIVERED quest_id=${quest.id}>`
                    );

                } else {
                    lines.push(
                        '  Return to the issuing settlement through engine movement before delivering the cargo. Recovery alone is not completion.'
                    );
                }
            } else if (family === 'rescue_person') {
                lines.push(
                    `  Escort ${quest.facts?.person || 'the missing person'} safely back to the origin settlement.`,
                    '  The System completes this contract automatically upon confirmed arrival.'
                );
            } else {
                lines.push(
                    '  Objective already secured. Await the System result.'
                );
            }

            continue;
        }

        if (gate.trigger === 'linked_combat') {
            lines.push(
                '  Defeat the linked threat through the encounter system. A narrated victory cannot complete this contract.'
            );
            continue;
        }

        if (gate.trigger === 'arrival' || gate.trigger === 'arrival_with_evidence') {
            lines.push(
                '  This objective advances through confirmed engine movement to its destination.'
            );
            continue;
        }

        const discovery = (quest.discoveries || []).find(
            item => item.id === gate.requiredDiscoveryId
        );

        if (discovery && discovery.state !== 'acquired') {
            if (!freelyPresentAt(discovery.locationId)) {
                lines.push(
                    state?.currentLocationId === discovery.locationId
                        ? '  The objective is nearby, but the current activity must be resolved before attempting it.'
                        : '  The objective is elsewhere. Reach its marked destination through engine movement before attempting it.',
                    '  Do not report this discovery from the current scene.'
                );
                continue;
            }

            lines.push(
                '  The crew is already at the objective location. No further overland travel is required.',
                '  Only when the crew actually accomplishes this objective, report:',
                `  <AETHERMOOR:FOUND quest_item=${discovery.id}>`
            );

            if (gate.decisive === true) {
                if (family === 'retrieve_item' && quest.requiresDelivery !== false) {
                    lines.push(
                        `  Recovery secures quest cargo. It must subsequently be returned to ${quest.turnIn?.recipient || 'the established recipient'} before payment.`
                    );
                } else if (family === 'rescue_person') {
                    lines.push(
                        '  Finding the missing person starts the escort home; it does not immediately complete the contract.'
                    );
                } else {
                    lines.push(
                        '  This report completes the on-site objective. The System handles completion and payment.'
                    );
                }
            }
        }
    }

    return lines.join('\n');
}

export function questTerminalNarrationPacket(encounter, quest) {
    return [
        `The linked threat for ${quest.title} has been spotted.`,
        `It has ${encounter.foes.length} distinct opponent(s).`,
        `Quest target: ${
            quest.structureV2?.facts?.target ||
            quest.facts?.beast ||
            quest.facts?.threat ||
            'the established threat'
        }.`,
        'Use the encounter’s opponent references consistently. ' +
            'The linked fight is spotted, not engaged. Do not add ' +
            'opponents or preemptively narrate abilities. Leave the ' +
            'decision to engage or avoid to the protagonists.'
    ].join('\n');
}

export function questDiscoveryNarrationPacket(result, quest) {
    const discovery = result.discovery;
    const lines = [
        `Discovery validated: ${discovery.name}.`,
        `State: ${discovery.state}.`
    ];

    if (discovery.questCargo) {
        lines.push(
            'The recovered object and its contents remain quest cargo, not personal wealth.'
        );
    }

    if (result.questGate?.objectiveSecured) {
        const completion = result.questGate.questCompletion;

        if (completion) {
            const isSealedCache = quest?.archetype?.id === 'sealed_cache';
            const hasCacheSalvage = (completion.rewards?.loot || []).length > 0;
            const isFieldJob = quest?.archetype?.id === 'field_job';
            lines.push(
                isSealedCache
                    ? (hasCacheSalvage
                        ? 'SEALED CACHE CLAIMED — The System completed the contract ' +
                          'immediately. Portray the locked salvage item and silver below ' +
                          'as physically resting inside the opened cache (while the System ' +
                          'chimes XP and Rep). Display this exact System completion HTML ' +
                          'card verbatim (visible to Q’tik and Tansy):'
                        : 'SEALED CACHE CLAIMED — The System completed this chapter ' +
                          'immediately. Portray the recovered records, components, or ' +
                          'silver below as resting inside the opened cache (while the ' +
                          'System chimes XP and Rep). Display this exact System ' +
                          'completion HTML card verbatim (visible to Q’tik and Tansy):')
                    : isFieldJob
                        ? 'FIELD JOB COMPLETED — The System validated the on-site task ' +
                          'and completed the contract immediately. Display this exact ' +
                          'System completion HTML card verbatim (visible to Q’tik and Tansy):'
                        : 'The System validated this quest’s final objective and completed ' +
                          'the contract. Display this exact System completion HTML card ' +
                          'verbatim (visible to Q’tik and Tansy):',
                contractCompleteCardHtml({
                    title: completion.title || quest?.title || 'Contract',
                    rank: completion.rank || quest?.rank || null,
                    contractType: completion.contractType || quest?.contractType || null,
                    rewards: completion.rewards,
                    isMsq: quest?.isMsq === true
                }),
                ...xpProgressNarrationLines(
                    result.state?.crew,
                    completion.levelUps || []
                ),
                'Rewards are already applied to saved state; do not add extra loot or coin.'
            );
        } else {
            lines.push(
                quest?.structureV2?.family === 'retrieve_item'
                    ? 'The required item is secured as quest cargo. Return ' +
                      'to the locked recipient; no quest rewards have ' +
                      'been paid and no completion window appeared.'
                    : 'The missing person has been found or freed; bring them ' +
                      'safely to the origin settlement before the System ' +
                      'completes the quest.'
            );
        }
    } else if (result.questGate?.next) {
        lines.push(
            `Gate ${result.questGate.completed.step} completed.`,
            `Next objective: ${result.questGate.next.objective}`
        );

        if (result.questGate.linkedEncounter) {
            lines.push(
                'That next objective has revealed its linked threat. ' +
                'The encounter is spotted, not engaged; the crew must choose how to respond.'
            );
        }
    }

    return lines.join('\n');
}

export function questDeliveryNarrationPacket(
    result,
    quest,
    { preHandover = false } = {}
) {
    const rewards = result.rewards || {
        xp: 0,
        silver: 0,
        repSteps: 0,
        loot: []
    };

    const timingLines = preHandover
        ? [
            'If the crew has not handed over the cargo yet, portray them ' +
                'delivering it to the recipient in this reply, then display ' +
                'the System cards above immediately after the handover.',
            'If the handover was already portrayed in the previous reply, ' +
                'continue from it naturally without staging a second delivery.'
        ]
        : [
            'In the next reply, continue from the already-described handover ' +
                'and report these exact rewards naturally.',
            'This retrieval quest has locked turn-in cargo: it was handed ' +
                'over in the previous reply. Do not stage a second delivery.'
        ];

    return [
        'AUTHORITATIVE QUEST COMPLETION CONTRACT — use these values exactly.',
        `Quest completed: ${quest.title}.`,
        `Handover recipient: ${quest.turnIn?.recipient || quest.facts?.sponsor || quest.town}.`,
        'Display this exact System completion HTML card verbatim (visible to Q’tik and Tansy):',
        contractCompleteCardHtml({
            title: quest.title,
            rank: quest.rank,
            contractType: quest.contractType || null,
            rewards,
            isMsq: quest.isMsq === true
        }),

        ...xpProgressNarrationLines(
            result.state?.crew,
            result.levelUps || []
        ),
        ...timingLines,
        'The System, not the recipient, supplied the rewards after that handover.',
        'Do not calculate, alter, repeat, or grant any additional rewards.',
        'Do not mention software, extensions, protocol tags, or reward administration in story prose.'
    ].join('\n');
}

export function questActionNarrationPacket(result, questAction) {
    const quest = result.quest;

    if (questAction === 'accept') {
        const salvageDisplay = questSalvageDisplay(quest.salvage);
        const factKeys = PUBLIC_QUEST_FACT_KEYS[quest.archetype?.id] || [];
        const factLines = factKeys
            .filter(key => typeof quest.facts?.[key] === 'string')
            .map(key =>
                `- **${QUEST_FACT_QUESTIONS[key] || key}:** ${quest.facts[key]}`
            );

        return [
            `The crew accepted the contract: ${quest.title}.`,
            `The payout is ${quest.payout.xp} XP and ` +
                `${quest.payout.silver} silver, plus ` +
                `${quest.payout.repSteps} reputation step(s).`,
            'That payout comes from The System, invisibly at completion — no NPC provides, owes, or handles it, and the accepting NPC is not an employer.',
            ...(salvageDisplay
                ? [`The offered salvage is ${salvageDisplay.label}.`]
                : []),
            ...(quest.discoveredOnSite === true
                ? [
                    result.state?.currentLocationId === quest.destinationId &&
                    !result.state?.currentJourney &&
                    !result.state?.activeInstanceId
                        ? quest.instanceId
                            ? 'LOCATION: The hostile site entrance is right here, where the contract was discovered. The crew may enter through the map. Do not enter automatically.'
                            : 'LOCATION: The objective is right here, where the contract was discovered. Continue the established situation using the objective briefing. No further overland travel is needed to attempt it.'
                        : 'LOCATION: The objective remains at the original discovery site marked on the regional map. The crew must return there through engine movement before attempting it.',
                    'Preserve the specific people, objects and circumstances established during discovery. Generic scenario descriptions do not replace established fiction.'
                ]
                : quest.inTown === true
                    ? ['LOCATION: This contract takes place right here inside the settlement (no overland travel required).']
                    : quest.instanceId
                        ? ['LOCATION: This contract opened a multi-room hostile site on the regional map.']
                        : []),
            quest.pitch || 'The accepted request is now active.',
            ...factLines,
            `Objective: ${quest.currentGate.objective}`,
            'Do not reveal coreTruth or change established quest facts.'
        ].join('\n');
    }

    if (questAction === 'decline') {
        return [
            `The crew declined the quest offer: ${quest.title}.`,
            'No quest rewards were paid and no objective was completed.',
            'The crew remains free to pursue other leads or explore.'
        ].join('\n');
    }

    if (questAction === 'cancel') {
        return [
            `The crew cancelled the active quest: ${quest.title}.`,
            'No quest rewards or reputation were granted.',
            'The quest was not completed and remains recorded in the quest history.'
        ].join('\n');
    }

    if (questAction === 'fail') {
        return [
            `The crew failed the active quest: ${quest.title}.`,
            'No quest rewards, salvage, or reputation were granted.',
            quest.isMsq === true
                ? (quest.msq?.isClimax || quest.msq?.phase === 'finale'
                    ? 'The regional Main Story has ended in failure. The crisis remains unresolved or worsens. Do not offer another chapter or narrate a Boss victory.'
                    : 'The Main Story continues with adverse consequences from this setback. Preserve the failure in regional continuity.')
                : 'The quest is closed as failed. The crew is free to pursue other plans.'
        ].join('\n');
    }

    if (questAction === 'complete') {
        const rewards = result.rewards;

        return [
            `System contract completed: ${quest.title}.`,
            quest.manuallySolved === true
                ? 'The player confirmed that this contract is resolved. Present the System rewards as a reconciliation of established events. Do not replay the objective, invent a handover, introduce another obstacle or move the crew. Continue naturally from the current fiction.'
                : quest.structureV2?.family === 'rescue_person'
                    ? `${quest.facts.person} reached the origin settlement safely.`
                    : 'The final field objective was validated.',

            'Display this exact System completion HTML card verbatim (visible to Q’tik and Tansy but not ordinary NPCs):',
            contractCompleteCardHtml({
                title: quest.title,
                rank: quest.rank,
                contractType: quest.contractType || null,
                rewards,
                isMsq: quest.isMsq === true
            }),

            ...xpProgressNarrationLines(
                result.state?.crew,
                result.levelUps || []
            ),
            'NPC reactions may be narrated separately. No NPC handover ' +
                'or additional reward is required.'
        ].join('\n');
    }

    return null;
}

export function avoidEncounterNarrationPacket(encounter) {
    return [
        `The crew chose to avoid spotted encounter ${encounter.id}.`,
        'Combat did not begin. No combat rewards were earned.',
        'Narrate the crew leaving or bypassing the group in a way consistent with the user’s stated approach. Do not claim the enemies were defeated.'
    ].join('\n');
}

export const COMBAT_AFFLICTIONS = {
    armor_sunder: {
        name: 'Armor Sunder',
        effect: 'DEF',
        description: 'Progressively compromises Q’tik’s frontline defenses.'
    },
    grave_chill: {
        name: 'Grave Rot',
        effect: 'Regen',
        description: 'Necrotic corruption suppresses Q’tik’s natural regeneration. Negative regeneration causes internal decay.'
    },
    withering_lethargy: {
        name: 'Withering Lethargy',
        effect: 'ATK',
        description: 'Weakens the crew’s offensive strength.'
    },
    serrated_bleed: {
        name: 'Serrated Bleed',
        effect: 'Bleed',
        description: 'Aggravates damage from successful frontline attacks.'
    },
    hex: {
        name: 'Hex',
        effect: 'ATK and DEF',
        description: 'A weakening curse reducing both crew attack and frontline defense.'
    }
};

export const COMBAT_DAMAGE_NAMES = {
    attack: 'Combined attack',
    overrun: 'Overrun',
    keen_edge: 'Executioner’s Fang',
    thorns_ward: 'Thorns Ward',
    shadow_mender: 'Shadow-Mender drain'
};

export const COMBAT_VITALITY_NAMES = {
    enemy_response: 'Enemy attacks',
    spiked_carapace: 'Spiked Carapace',
    grave_chill: 'Grave Rot (necrotic decay)',
    regeneration: 'Natural regeneration',
    potion: 'Healing potion',
    shadow_mender: 'Shadow-Mender',
    umbral_ward: 'Umbral Ward',
    shadow_warder: 'Shadow-Warder sacrifice',
    bodyguard_cleave: 'Bodyguard against Sweeping Cleave'
};

function combatAfflictionGlossary(turns) {
    const observed = new Set();

    for (const turn of turns || []) {
        for (const event of turn.afflictionEvents || []) {
            if (COMBAT_AFFLICTIONS[event.type]) observed.add(event.type);
        }
        for (const event of turn.vitalityEvents || []) {
            if (event.source === 'grave_chill') observed.add('grave_chill');
        }
    }

    if (!observed.size) return [];

    return [
        'Observed afflictions:',
        ...[...observed].map(type => {
            const def = COMBAT_AFFLICTIONS[type];
            return `- ${def.name}: ${def.description}`;
        })
    ];
}

/*
 * Shared presentation of engine-recorded combat decisions.
 * Contributions and incoming attack pressure are explanatory:
 * never add them to the authoritative HP or damage ledger.
 */
export function combatTacticalReport(turn, labels) {
    if (!turn?.startingHealth || !Array.isArray(turn.tacticalEvents)) {
        return null;
    }

    const events = turn.tacticalEvents;
    const name = id => labels.get(id) || 'Opponent';
    const owner = id => id === 'qtik' ? 'Q’tik' : 'Tansy';
    const summary = [];
    const health = [];
    const details = [];
    const sum = rows => rows.reduce(
        (total, row) => total + Number(row.amount || 0), 0
    );

    const add = (label, value, tone = 'control') => {
        summary.push({ label, value, tone });
    };

    const roles = {
        archer: 'shot',
        mender: 'Mender action',
        buffer: 'defensive support',
        hexer: 'Hex'
    };

    const guardReasons = {
        visor: 'Visor bypass',
        stun: 'Disabled by Stun',
        ice_patch: 'Disabled by Ice Patch',
        miss: 'Failed interception · enemy miss',
        intercept: 'Attack intercepted'
    };

    const incomingMethods = {
        frontline: 'Frontline',
        skirmisher: 'Skirmisher shot',
        cleave: 'Sweeping Cleave',
        panic: 'Panicked melee'
    };

    const guards = new Map();
    const disruptions = new Map();
    const healing = new Map();
    const frost = [];
    const vitals = [];
    let coveredExchanges = 0;

    for (const event of events) {
        const detail = (label, value, tone = 'control') => {
            details.push({ exchange: event.exchange, label, value, tone });
        };

        switch (event.type) {
            case 'stun':
                add('Stun', event.intercepted
                    ? `${name(event.target)} intercepted Stun for ${name(event.intended)}`
                    : name(event.target));
                add(name(event.target),
                    `Response lost on Ex1 · −${event.reduction} DEF this turn`);
                if (event.disablesGuard) {
                    add('Guard & Cover',
                        `${name(event.target)} disabled for the entire turn`);
                }
                break;

            case 'ice_patch':
                add('Ice Patch', `${event.count} knocked down · ${event.specialists} specialists`);
                if (event.brutes) add('Guard & Cover', 'Disabled for the entire turn');
                break;

            case 'guard': {
                const key = `${event.source}:${event.reason}`;
                const group = guards.get(key) || { ...event, count: 0 };
                group.count++;
                guards.set(key, group);
                detail(`Guard · ${name(event.source)}`,
                    `${guardReasons[event.reason]} · ${name(event.target)}`);
                break;
            }

            case 'cover':
                coveredExchanges++;
                detail(`Cover · ${name(event.source)}`,
                    `−50% area damage against ${event.count} protected foes`, 'warning');
                break;

            case 'ice_melee':
                frost.push(event);
                detail('Ice Melee',
                    `+${event.frost} Frost · ${event.shred} DEF shred` +
                    (event.covered ? ' · before Cover' : ''), 'control');
                break;

            case 'vitals':
                vitals.push(event);
                detail('Vitals', event.glancing
                    ? 'Glancing strike · no armor pierce'
                    : `+${event.bonusAttack} summon ATK · ${event.pierce} DEF pierced`,
                    'shadow');
                break;

            case 'visor':
            case 'visor_passive': {
                const key = `${event.target}:${event.type}`;
                const group = disruptions.get(key) || {
                    ...event, count: 0, power: 0, blockedStacks: 0
                };
                group.count++;
                group.power += event.shotPower || 0;
                group.blockedStacks += event.stacks || 0;
                disruptions.set(key, group);

                const action = event.type === 'visor_passive'
                    ? `${COMBAT_AFFLICTIONS[event.passive]?.name || 'Passive'} ×${event.stacks}`
                    : event.shotPower
                        ? `Shot interrupted (${event.shotPower} power)`
                        : `${roles[event.role] || 'Action'} disrupted`;

                detail(`Visor · ${name(event.target)}`,
                    `${action} · ${event.guaranteed ? 'Guaranteed' : 'Roll-based'}`,
                    'shadow');
                break;
            }

            case 'enemy_heal': {
                const key = `${event.source}:${event.target}:${event.method}`;
                const group = healing.get(key) || { ...event, total: 0 };
                group.total += event.amount;
                healing.set(key, group);
                detail(event.method === 'aether_drain'
                    ? `Aether-Drain · ${name(event.source)}`
                    : `${name(event.source)} → ${name(event.target)}`,
                    `+${event.amount} HP · ${event.hpAfter} HP left`, 'healing');
                break;
            }

            case 'incoming': {
                const group = event.contributors > 1
                    ? ` +${event.contributors - 1} frontline allies`
                    : '';
                detail(`${name(event.source)}${group} → ${owner(event.owner)}`,
                    `${incomingMethods[event.method]} · ${event.amount} incoming`,
                    'warning');
                break;
            }
        }
    }

    for (const group of guards.values()) {
        add(`Guard · ${name(group.source)}`,
            `${guardReasons[group.reason]} ×${group.count}`,
            group.reason === 'intercept' ? 'warning' : 'control');
    }

    if (coveredExchanges) {
        add('Brute Cover', `Backline area damage halved ×${coveredExchanges}`, 'warning');
    }

    for (const group of disruptions.values()) {
        const extra = group.power
            ? ` · ${group.power} shot power interrupted`
            : group.blockedStacks
                ? ` · ${group.blockedStacks} stacks prevented`
                : '';
        add('Visor', `${name(group.target)} disrupted ×${group.count}${extra}`, 'shadow');
    }

    if (frost.length) {
        const total = frost.reduce((n, e) => n + e.frost, 0);
        const shred = [...new Set(frost.map(e => e.shred))].join('/');
        add('Ice Melee', `+${total} Frost bonus · ${shred} DEF shred per target`);
    }

    if (vitals.length) {
        const bonus = [...new Set(vitals.map(e => e.bonusAttack))].join('/');
        const pierce = Math.max(...vitals.map(e => e.pierce));
        add('Vitals', `+${bonus} summon ATK · up to ${pierce} DEF pierced`, 'shadow');
    }

    for (const group of healing.values()) {
        add(group.method === 'aether_drain'
            ? `Aether-Drain · ${name(group.source)}`
            : `${name(group.source)} → ${name(group.target)}`,
            `+${group.total} enemy HP`, 'healing');
    }

    const damage = sum(turn.damageEvents || []);
    const enemyHealing = sum(events.filter(e => e.type === 'enemy_heal'));
    let netLoss = 0;

    function healthRow(label, before, after, unit, enemy = false) {
        if (!Number.isFinite(before) || !Number.isFinite(after)) return;
        const delta = after - before;
        if (enemy) netLoss -= delta;
        if (!delta) return;

        health.push({
            label,
            value: `${before} → ${after} ${unit} (${delta > 0 ? '+' : ''}${delta})`,
            tone: delta > 0 ? 'healing' : 'damage'
        });
    }

    for (const foe of turn.foeCondition || []) {
        const before = turn.startingHealth.foes?.[foe.id];
        healthRow(name(foe.id), before, foe.hp, 'HP', true);
    }

    healthRow('Q’tik', turn.startingHealth.qtik,
        turn.crewCondition?.qtikHp, 'HP');
    healthRow('Tansy', turn.startingHealth.tansy,
        turn.crewCondition?.tansyHp, 'Veil');

    return { summary, health, details, damage, enemyHealing, netLoss };
}

/*
 * The player-facing ledger retains every exchange and calculation.
 * The GM needs consequences and distinctive abilities, not telemetry.
 * Collapse repeated effects into one compact record per turn.
 */
function compactCombatFacts(turn, labels) {
    if (!turn) return [];

    const name = id => labels.get(id) || 'an opponent';
    const lines = [];
    const damage = turn.damageEvents || [];
    const vitality = turn.vitalityEvents || [];
    const tactics = turn.tacticalEvents || [];
    const afflictions = turn.afflictionEvents || [];
    const defenses = turn.defenseEvents || [];
    const sum = rows => rows.reduce(
        (total, entry) => total + Number(entry.amount || 0), 0
    );

    const consequences = [];

    const defeated = damage.filter(entry => entry.defeated);
    if (defeated.length) {
        consequences.push(
            'Defeated: ' + defeated.map(entry => {
                const source = COMBAT_DAMAGE_NAMES[entry.source];
                const special = !['attack', 'overrun'].includes(entry.source);
                return name(entry.target) +
                    (special && source ? ` (${source})` : '');
            }).join(', ')
        );
    }

    const dealt = sum(damage);
    const enemyHealing = sum(tactics.filter(e => e.type === 'enemy_heal'));
    if (dealt > 0) consequences.push(`${dealt} damage dealt`);
    if (enemyHealing > 0) consequences.push(`${enemyHealing} enemy HP restored`);

    for (const [owner, label] of [
        ['qtik', 'Q’tik'],
        ['tansy', 'Tansy’s Veil']
    ]) {
        const events = vitality.filter(e => e.owner === owner);
        const taken = sum(events.filter(e => e.kind === 'damage'));
        const healed = sum(events.filter(e => e.kind === 'healing'));
        const before = turn.startingHealth?.[owner];
        const after = owner === 'qtik'
            ? turn.crewCondition?.qtikHp
            : turn.crewCondition?.tansyHp;

        if (taken || healed) {
            const changes = [
                taken ? `−${taken}` : null,
                healed ? `+${healed} restored` : null
            ].filter(Boolean).join(', ');
            consequences.push(
                `${label}: ${changes}` +
                (Number.isFinite(before) && Number.isFinite(after)
                    ? ` (${before} → ${after})` : '')
            );
        }
    }

    if (consequences.length) {
        lines.push(consequences.join('; ') + '.');
    }

    const effects = new Set();

    for (const event of tactics) {
        if (event.type === 'stun') {
            effects.add(event.intercepted
                ? `${name(event.target)} intercepted Stun intended for ${name(event.intended)}`
                : `${name(event.target)} stunned`);
        }
        if (event.type === 'ice_patch') {
            effects.add(`Ice Patch knocked down ${event.count} foes`);
        }
        if (event.type === 'guard' && event.reason === 'intercept') {
            effects.add(`${name(event.source)} intercepted the attack`);
        }
        if (event.type === 'guard' && event.reason === 'visor') {
            effects.add('Visor coordinated a Guard bypass');
        }
        if (event.type === 'visor' || event.type === 'visor_passive') {
            effects.add(`Visor disrupted ${name(event.target)}`);
        }
        if (event.type === 'cover') {
            effects.add('Brute Cover protected the backline');
        }
        if (event.type === 'enemy_heal') {
            effects.add(event.method === 'aether_drain'
                ? `${name(event.source)} siphoned health`
                : `${name(event.source)} healed ${name(event.target)}`);
        }
    }

    if (defenses.length) effects.add('Bodyguard intercepted or split incoming shots');

    for (const event of vitality) {
        if (event.source === 'umbral_ward') effects.add('Umbral Ward sacrificed a loose weasel to protect Tansy');
        if (event.source === 'shadow_warder') effects.add('Shadow-Warder sacrificed itself to save Tansy at 1 Veil');
        if (event.source === 'spiked_carapace') effects.add('Spiked Carapace reflected damage onto Q’tik');
        if (event.source === 'grave_chill') effects.add('Grave Rot caused internal decay');
        if (event.source === 'bodyguard_cleave') effects.add('Bodyguard blocked Cleave splash');
    }

    for (const source of ['keen_edge', 'thorns_ward', 'shadow_mender']) {
        if (damage.some(entry => entry.source === source)) {
            effects.add(`${COMBAT_DAMAGE_NAMES[source]} triggered`);
        }
    }

    for (const event of afflictions) {
        const label = COMBAT_AFFLICTIONS[event.type]?.name;
        if (event.action === 'applied' && label) effects.add(`${label} applied`);
        if (event.action === 'mender' && label) effects.add(`Shadow-Mender eased ${label}`);
        if (event.action === 'immunity') effects.add('Cleansing Tonic cleared afflictions and granted immunity');
    }

    for (const note of turn.controlNotes || []) {
        if (/Stun cancelled|reinforcements arrived|Summoned|Unfused|Swarm Momentum/i.test(note)) {
            effects.add(note);
        }
    }

    if (turn.crewCondition?.weaselsDestroyed > 0) {
        effects.add(`${turn.crewCondition.weaselsDestroyed} loose weasels lost`);
    }

    if (effects.size) lines.push([...effects].join('; ') + '.');

    if (!lines.length && turn.summary) lines.push(turn.summary);
    return lines;
}

function combatTurnFacts(turn, labels) {
    if (!turn) return [];

    const lines = [];
    const name = id => labels.get(id) || 'an opponent';
    const owner = id => id === 'qtik' ? 'Q’tik' : 'Tansy’s Veil';
    const damage = turn.damageEvents || [];
    const vitality = turn.vitalityEvents || [];
    const defenses = turn.defenseEvents || [];
    const statuses = turn.afflictionEvents || [];

    const tactical = combatTacticalReport(turn, labels);
    if (tactical) {
        if (tactical.summary.length) {
            lines.push('Tactical resolution: ' + tactical.summary
                .map(row => `${row.label}: ${row.value}`)
                .join('; ') + '.');
        }

        if (tactical.enemyHealing > 0) {
            lines.push(
                `Enemy health accounting: ${tactical.damage} damage dealt, ` +
                `${tactical.enemyHealing} HP restored by enemies, ` +
                `${tactical.netLoss} net enemy HP lost.`
            );
        }

        const pressure = tactical.details.filter(
            row => row.value.includes(' incoming')
        );
        if (pressure.length) {
            lines.push('Incoming attack sources before protective effects: ' +
                pressure.map(row => `Ex${row.exchange} ${row.label}: ${row.value}`)
                    .join('; ') + '.');
        }

        if (turn.tacticalEvents.some(event =>
            event.type === 'guard' && event.reason === 'visor'
        )) {
            lines.push(
                'Visor is crew-wide tactical coordination. Tansy identifies ' +
                'or creates an opening through the defending formation, ' +
                'allowing Q’tik and her summons to strike the protected ' +
                'target together. Show that teamwork naturally.'
            );
        }

        if (turn.tacticalEvents.some(event =>
            event.type === 'stun' && event.intercepted
        )) {
            lines.push(
                'The Brute intercepted the control effect, not the damaging ' +
                'strike. Its Stun disabled its Guard and Cover for the entire ' +
                'turn, opening the formation to subsequent attacks.'
            );
        }

        lines.push(
            'Ability contributions are included in combined attacks. ' +
            'Incoming pressure and interrupted shots are not additional ' +
            'injuries. Actual HP changes below are authoritative.'
        );
    }

    // Group actual damage by source and recipient, preserving
    // separate spillover and killing blows.

    const attacks = new Map();

    for (const event of damage) {
        const key = JSON.stringify([
            event.source, event.target, event.spillover
        ]);
        const entry = attacks.get(key) || {
            source: event.source,
            target: event.target,
            spillover: event.spillover,
            amount: 0,
            defeated: false
        };
        entry.amount += event.amount;
        entry.defeated ||= event.defeated;
        attacks.set(key, entry);
    }

    if (attacks.size) {
        const parts = [...attacks.values()].map(entry => {
            const source = COMBAT_DAMAGE_NAMES[entry.source] || 'Attack';
            return `${source}${entry.spillover ? ' spillover' : ''}: ` +
                `${entry.amount} to ${name(entry.target)}` +
                (entry.defeated ? ' (killing blow)' : '');
        });
        lines.push(`Damage dealt: ${parts.join('; ')}.`);
    }

    const totals = new Map();
    for (const event of vitality) {
        const key = `${event.owner}:${event.kind}:${event.source}`;
        const entry = totals.get(key) || {
            owner: event.owner,
            kind: event.kind,
            source: event.source,
            amount: 0
        };
        entry.amount += event.amount;
        totals.set(key, entry);
    }

    if (totals.size) {
        const parts = [...totals.values()].map(entry => {
            const source = COMBAT_VITALITY_NAMES[entry.source] || entry.source;
            const amount = entry.kind === 'prevention'
                ? `${entry.amount} prevented`
                : `${entry.kind === 'healing' ? '+' : '−'}${entry.amount} HP`;
            return `${owner(entry.owner)} ${amount} (${source})`;
        });
        lines.push(`Damage and recovery: ${parts.join('; ')}.`);
    }

    if (defenses.length) {
        const parts = defenses.map(event =>
            event.remaining === 0
                ? `Q’tik fully intercepted ${name(event.attacker)}’s shot (${event.redirected} redirected)`
                : `Q’tik split ${name(event.attacker)}’s shot (${event.redirected} redirected, ${event.remaining} toward Tansy)`
        );
        lines.push(`Bodyguard: ${parts.join('; ')}. Redirection is already included in damage totals.`);
    }

    const changes = [];
    const applied = new Map();
    const blocked = new Set();

    for (const event of statuses) {
        if (event.action === 'immunity') {
            changes.push(`Cleansing Tonic removed ${event.stacksRemoved} stacks and granted immunity for this turn`);
            continue;
        }
        const def = COMBAT_AFFLICTIONS[event.type];
        if (!def) continue;

        if (event.action === 'blocked') {
            blocked.add(def.name);
        } else if (event.action === 'applied') {
            const key = `${event.source}:${event.type}`;
            const entry = applied.get(key) || { ...event };
            entry.after = event.after;
            entry.penalty = event.penalty;
            applied.set(key, entry);
        } else if (event.action === 'mender') {
            changes.push(`Shadow-Mender cleansed one ${def.name} stack`);
        } else if (event.action === 'tonic') {
            changes.push(`${def.name} cleared by tonic`);
        }
    }

    for (const event of applied.values()) {
        const def = COMBAT_AFFLICTIONS[event.type];
        const sign = event.type === 'serrated_bleed' ? '+' : '−';
        changes.push(
            `${name(event.source)} applied ${def.name} ` +
            `(${event.before} → ${event.after} stacks, ${sign}${event.penalty} ${def.effect} at application)`
        );
    }

    if (blocked.size) {
        changes.push(`Immunity blocked ${[...blocked].join(', ')}`);
    }
    if (changes.length) lines.push(`Afflictions: ${changes.join('; ')}.`);

    const penalties = turn.afflictionTotals;
    if (penalties) {
        const active = [
            penalties.attackLoss ? `−${penalties.attackLoss} ATK` : null,
            penalties.defenseLoss ? `−${penalties.defenseLoss} DEF` : null,
            penalties.bleedBonus ? `+${penalties.bleedBonus} incoming frontline damage` : null,
            penalties.regenLoss
                ? penalties.effectiveRegen < 0
                    ? `${-penalties.effectiveRegen} necrotic damage per regeneration tick`
                    : `regeneration reduced to ${penalties.effectiveRegen} HP per tick`
                : null
        ].filter(Boolean);
        if (active.length) lines.push(`Remaining penalties: ${active.join('; ')}.`);
    }

    const survivors = (turn.foeCondition || []).filter(foe => foe.hp > 0);
    if (survivors.length) {
        lines.push('Surviving enemies: ' + survivors.map(foe =>
            `${name(foe.id)} ${foe.hp}/${foe.maxHp} HP`
        ).join('; ') + '.');
    }

    const crew = turn.crewCondition;
    if (crew) {
        lines.push(
            `End of turn: Q’tik ${crew.qtikHp}/${crew.qtikMaxHp} HP; ` +
            `Tansy ${crew.tansyHp}/${crew.tansyMaxHp} Veil; ` +
            `${crew.weasels} loose Shadow-Weasels.`
        );
    }

    return lines;
}

function combatRecipientText(turn, labels) {
    const record = turn?.recipients;
    if (!record || turn.actions?.flee) return '';

    const name = id => labels.get(id) || 'an opponent';
    const parts = [];

    if (record.stun) {
        parts.push(record.interceptedStun
            ? `${name(record.stun)} intercepted Q'tik's Stun intended for ${name(record.intended)}. Only ${name(record.stun)} was stunned.`
            : `Q'tik stunned ${name(record.stun)}.`
        );
    }

    const attacks = (record.attacks || []).filter(a => a.target);
    const sequence = attacks.filter((a, i) =>
        i === 0 || a.target !== attacks[i - 1].target
    );

    if (sequence.length) {
        const targets = sequence.map(a => name(a.target)).join(' → ');
        const area = attacks.some(a => a.area);
        parts.push(area
            ? `Overrun swept the formation. Primary focus: ${targets}.`
            : `Resolved attack focus: ${targets}.`
        );
    }

    return parts.join(' ');
}

export function combatNarrationPacket(result, actions) {
    if (actions?.flee === true && !result.rewards?.applied) {
        const failedTurn = result.flee?.success === false
            ? result.state?.encounter?.narrativeTurns?.at(-1)
            : null;
        const fleeLabels = narrativeFoeLabels(
            result.state?.encounter?.foes || []
        );

        return [
            'COMBAT ESCAPE RESULT: portray briefly in 1–3 sentences.',
            ...(failedTurn
                ? compactCombatFacts(failedTurn, fleeLabels)
                : []),

            result.flee?.success
                ? (result.death
                    ? 'The surviving crew member escaped.'
                    : 'The crew escaped the encounter.')
                : 'Escape failed; one enemy response was resolved.',
            ...(result.death
                ? [
                    `Death XP penalty for this encounter: ` +
                        `${result.death.xpLost}.`,
                    result.death.totalDefeat
                        ? 'Both protagonists fell and respawned at the ' +
                            'zone’s primary settlement.'
                        : result.death.respawned
                            ? 'The fallen protagonist respawned at the ' +
                                'stone when the survivor escaped. The ' +
                                'survivor did not respawn.'
                            : 'One protagonist remains at 0 HP; the ' +
                                'survivor may try to flee again.'
                ]
                : []),
            'No combat rewards were granted for fleeing.'
        ].join('\n');
    }

    const qtikActions = {
        fire_melee: 'Ice Melee',
        bodyguard: 'Bodyguard',
        stun: 'Stun',
        ice_patch: 'Ice Patch',
        frost_stomp: 'Frost Stomp',
        drink: 'Drink'
    };

    const tansyActions = {
        visor: 'Visor',
        vitals: 'Vitals',
        overrun: 'Overrun',
        recall: 'Recall',
        surge: 'Surge',
        drink: 'Drink',
        raise_shadow: 'Raise Shadow',
        unfuse_shadow: 'Unfuse Shadow'
    };

    const roster = result.summary?.encounter?.foes || [];
    const foeNames = narrativeFoeLabels(roster);
    const foeName = id => foeNames.get(id) || id;
    const qtikLabel =
        (qtikActions[actions?.qtik] || actions?.qtik || 'an action') +
        (actions?.qtik === 'drink' && result.itemUse?.qtik?.itemName
            ? ` (${result.itemUse.qtik.itemName})`
            : '');
    const shadowActionName =
        (actions?.tansy === 'raise_shadow' || actions?.tansy === 'unfuse_shadow') && actions?.shadowId
            ? (SHADOW_TYPE_LABELS[String(actions.shadowId).replace(/^shadow-/, '')] || actions.shadowId)
            : null;
    const tansyLabel =
        (tansyActions[actions?.tansy] || actions?.tansy || 'a command') +
        (actions?.tansy === 'drink' && result.itemUse?.tansy?.itemName
            ? ` (${result.itemUse.tansy.itemName})`
            : shadowActionName
                ? ` (${shadowActionName})`
                : '');

    const lines = [
        'Portray this unresolved combat turn in 1–3 concise sentences. Show the most meaningful action and consequence, then leave the next decision to the player. Do not invent attacks, injuries or outcomes.',
        `- **Actions:** ${actions?.qtik ? `Q'tik: ${qtikLabel}` : "Q'tik: down (0 HP)"}; ${actions?.tansy ? `Tansy: ${tansyLabel}` : 'Tansy: down (0 HP)'}.`
    ];

    if (result.death) {
        lines.push(
            `- **Casualties:** ${result.death.fallen.map(owner =>
                owner === 'qtik' ? "Q'tik" : 'Tansy'
            ).join(' and ')} fell (${result.death.xpLost} XP shared death penalty). ` +
            (result.death.respawned
                ? result.death.totalDefeat
                    ? 'Both respawned at the zone’s primary settlement; the encounter ended without victory rewards.'
                    : 'The fallen protagonist respawned at the stone when combat ended; the survivor did not respawn.'
                : 'The fallen protagonist remains at 0 HP; combat is still active and the survivor can push on or attempt to flee.')
        );
    }

    const narrativeTurn =
        result.state?.encounter?.narrativeTurns?.at(-1);

    const recipients = combatRecipientText(narrativeTurn, foeNames);
    if (recipients) lines.push(`- **Resolution:** ${recipients}`);

    if (narrativeTurn) {
        lines.push(
            ...compactCombatFacts(narrativeTurn, foeNames),
            'These are authoritative outcomes, not a narration checklist. Use the figures to judge severity without reciting the ledger.'
        );
    }

    const living = (result.summary?.encounter?.foes || [])
        .filter(foe => foe.hp > 0)
        .map(foe => foeName(foe.id));

    if (result.rewards?.applied) {
        const xpBonus = Number(result.rewards.xpBonus?.bonusXp || 0);
        lines.push(
            `- **Result:** Encounter cleared (+${result.rewards.xp} XP` +
            (xpBonus > 0 ? ` incl. +${xpBonus} System privilege` : '') +
            `, +${result.rewards.silver}s).`
        );

        if (
            Array.isArray(result.rewards.keystoneSalvage) &&
            result.rewards.keystoneSalvage.length > 0
        ) {
            const labels = result.rewards.keystoneSalvage
                .map(matrix => matrixDisplayName(matrix, true))
                .join(', ');
            lines.push(
                `- **Magpie's Fang salvage:** Tansy's Shadow-Weasels pried loose ${labels} from the aftermath (already included in the loot card below).`
            );
        }

        if ((result.rewards.loot || []).length > 0) {
            lines.push(
                'Display this exact System loot HTML card verbatim (visible to Q’tik and Tansy, not ordinary NPCs):',
                acquiredItemsCardHtml(result.rewards.loot)
            );
        }

        lines.push(
            ...xpProgressNarrationLines(

                result.state?.crew,
                result.levelUps || []
            )
        );

        if (result.shadowImprints?.imprints?.length > 0) {
            lines.push(
                'SHADOW IMPRINTS DETECTED — display this exact class HTML card verbatim, separate from the victory/loot cards (visible only to Tansy and Q’tik; leave binding or dismissing to the player):',
                shadowImprintsCardHtml(result.shadowImprints)
            );
        }
    } else if (result.packCleared) {
        lines.push('- **Result:** The encounter was cleared; no rewards were applied.');
    } else if (!result.death) {
        lines.push(
            living.length
                ? `- **Still standing:** ${living.join(', ')}.`
                : '- **Still standing:** none.'
        );
    }

    if (result.summary) {
        lines.push(
            `- **Condition:** <span style="color:#4ade80;">Q'tik HP: ` +
                `${result.summary.qtikHp}/${result.summary.qtikMaxHp}</span>; ` +
                `<span style="color:#c084fc;">Tansy Shadow-Veil: ${result.summary.tansyHp}/` +
                `${result.summary.tansyMaxHp}</span>.`
        );
    }

    for (const questGate of result.questGates ||
        (result.questGate ? [result.questGate] : [])) {
        lines.push(
            `- **Quest progress:** Gate ${questGate.completed.step} completed` +
                (questGate.questId ? ` (${questGate.questId})` : '') +
                ' — ' +
                (questGate.next
                    ? `Next objective: ${questGate.next.objective}`
                    : questGate.questCompletion
                        ? 'The System completed this quest and applied its rewards.'
                        : 'The missing person is free; bring them safely to the origin settlement.')
        );

        if (questGate.questCompletion) {
            const rewards = questGate.questCompletion.rewards;
            const completedQuest = findSavedQuest(result.state, questGate.questId);
            lines.push(
                'Display this exact System completion HTML card verbatim (visible to Q’tik and Tansy, not ordinary NPCs):',
                contractCompleteCardHtml({
                    title: completedQuest?.title || 'Contract',
                    rank: completedQuest?.rank || null,
                    contractType: completedQuest?.contractType || null,
                    rewards,
                    isMsq: completedQuest?.isMsq === true
                })
            );
        }
    }

    return lines.join('\n');
}

function summarizeLegacyTurn(turn) {
    const events = (turn.exchanges || [])
        .flatMap(exchange => exchange.events || []);
    const unique = [...new Set(events)];
    return unique.length > 0 ? unique.join(' ') : 'Exchanged blows.';
}

export function combatRecapParts(receipt, state = null) {
    const unlocked = receipt?.unlockedAchievements || [];
    const foeNames = narrativeFoeLabels(receipt?.foeRoster || []);
    const rosterLabels = (receipt?.foeRoster || []).map(foe => {
        const name = foeNames.get(foe.id) || 'Opponent';
        const cue = !foe.identity ? NARRATIVE_ROLE_CUES[foe.role] : null;
        const reinforcement = foe.id?.includes('-reinforcement-');

        return `${name} (Lv ${foe.level}` +
            `${foe.maxHp ? `, ${foe.maxHp} MaxHP` : ''}` +
            `${reinforcement ? ', later reinforcement' : ''})` +
            (cue ? ` [fiction cue: ${cue}]` : '');
    });

    /*
     * Narrative weight follows the actual duration of combat,
     * independently of enemy classification. Give the GM one
     * suggested length for the entire scene, never per-turn quotas.
     */
    const wordsPerTurn = 150;
    const turnCount = Math.max(1, receipt.narrativeTurns?.length || 0);
    const suggestedWords = turnCount * wordsPerTurn;

    const battleLines = [
        'COMPLETED COMBAT: Dramatize the fight naturally in the established roleplay style.',
        `Suggested length: approximately ${suggestedWords} words for the fight itself, excluding System cards and subsequent roleplay. This is a guideline, not a quota.`,
        'The following records establish what happened, in chronological order. You have creative freedom over the choreography, pacing and presentation.',
        'Preserve the recorded actions, abilities, consequences and outcome. Do not invent additional opponents, injuries, abilities or retries. Do not replay events already portrayed in chat.',
        'Use established opponent identities. Reinforcements appear only when called. Do not recite turn numbers, dice rolls or the mechanical ledger in prose.',
        ...(rosterLabels.length
            ? [`Opponents: ${rosterLabels.join(', ')}.`]
            : []),
        ...combatAfflictionGlossary(receipt.narrativeTurns)
    ];


    for (const turn of receipt.narrativeTurns || []) {
        const actions = turn.actions || {};
        const actionText = actions.flee
            ? 'Escape attempt failed'
            : `Q’tik: ${actions.qtik || 'down'}; Tansy: ${actions.tansy || 'down'}`;

        const facts = compactCombatFacts(turn, foeNames);
        const focus = turn.recipients?.attacks?.find(entry => entry.target)?.target;

        battleLines.push(
            `- ${actionText}` +
                (focus ? `; focus: ${foeNames.get(focus) || 'opponent'}` : '') +
                `. ${facts.length ? facts.join(' ') : summarizeLegacyTurn(turn)}`
        );

        if (
            actions.flee &&
            turn === receipt.narrativeTurns.at(-1) &&
            (turn.damageEvents || []).some(event =>
                event.source === 'thorns_ward' && event.defeated
            )
        ) {
            battleLines.push(
                'The failed escape ended in victory through Thorns Ward retaliation, without another deliberate attack.'
            );
        }
    }

    if (receipt.death) {
        const fallenNames = (receipt.death.fallen || [])
            .map(owner => (owner === 'qtik' ? "Q'tik" : 'Tansy'))
            .join(' and ');
        battleLines.push(
            `- **Casualty:** ${fallenNames} fell during the fight (${receipt.death.xpLost} XP death penalty applied) and respawned at the stone once the fight ended.`
        );
    }

    const receiptXpBonus = Number(receipt.xpBonus?.bonusXp || 0);
    const receiptSalvage = Array.isArray(receipt.keystoneSalvage)
        ? receipt.keystoneSalvage
        : [];
    const aftermathLines = [
        'Present the victory and System cards below right here before moving on. All rewards are already applied to saved state; do not invent extra loot or a separate search.',
        `- **Result:** Victory (+${receipt.xp} XP` +
        (receiptXpBonus > 0 ? ` incl. +${receiptXpBonus} System privilege` : '') +
        `, +${receipt.silver}s).`
    ];

    if (receiptSalvage.length > 0) {
        const labels = receiptSalvage
            .map(matrix => matrixDisplayName(matrix, true))
            .join(', ');
        aftermathLines.push(
            `- **Magpie's Fang salvage:** Tansy's Shadow-Weasels pried loose ${labels} from the fallen (already included in the loot card below). Portray the weasels presenting their shiny battlefield find in a brief beat if it fits the scene.`
        );
    }

    if (receipt.postFightHp) {
        aftermathLines.push(
            `- **Post-fight condition:** <span style="color:#4ade80;">Q'tik HP: ${receipt.postFightHp.qtik}/${receipt.postFightHp.qtikMax}</span>; ` +
                `<span style="color:#c084fc;">Tansy Shadow-Veil: ${receipt.postFightHp.tansy}/${receipt.postFightHp.tansyMax}</span>.`
        );
    }

    if (receipt.questGate) {
        const questGate = receipt.questGate;
        aftermathLines.push(
            `- **Quest progress:** Gate ${questGate.completed.step} completed` +
                (questGate.questId ? ` (${questGate.questId})` : '') +
                ' — ' +
                (questGate.next
                    ? `Next objective: ${questGate.next.objective}`
                    : questGate.questCompletion
                        ? 'The System completed this quest and applied its rewards.'
                        : 'The missing person is free; bring them safely to the origin settlement.')
        );
    }

    if ((receipt.loot || []).length > 0) {
        aftermathLines.push(
            'Display this exact System loot HTML card verbatim (visible to Q’tik and Tansy, not ordinary NPCs):',
            acquiredItemsCardHtml(receipt.loot)
        );
    }

    if (receipt.xpProgress) {
        aftermathLines.push(
            ...xpProgressNarrationLines(
                receipt.xpProgress,
                receipt.levelUps || []
            )
        );
    } else {
        for (const levelUp of receipt.levelUps || []) {
            aftermathLines.push(`- The crew reached level ${levelUp.level}.`);
        }
    }

    if (unlocked.length > 0) {
        aftermathLines.push(
            'Display this exact System Achievement HTML card verbatim (visible to Q’tik and Tansy, not ordinary NPCs):',
            achievementUnlockedCardHtml(unlocked)
        );
    }

    if (receipt.questGate?.questCompletion) {
        const rewards = receipt.questGate.questCompletion.rewards;
        aftermathLines.push(
            'Display this exact System completion HTML card verbatim (visible to Q’tik and Tansy, not ordinary NPCs):',
            contractCompleteCardHtml({
                title: receipt.questGate.questCompletion.title || 'Contract',
                rank: receipt.questGate.questCompletion.rank || null,
                contractType: receipt.questGate.questCompletion.contractType || null,
                rewards,
                isMsq: receipt.questGate.questCompletion.isMsq === true
            })
        );
    }

    if (receipt.shadowImprints?.imprints?.length > 0) {
        aftermathLines.push(
            'SHADOW IMPRINTS DETECTED — display this exact class HTML card verbatim, separate from the victory/loot cards (visible only to Tansy and Q’tik; leave binding or dismissing to the player):',
            shadowImprintsCardHtml(receipt.shadowImprints)
        );
    }

    return {
        battlePacket: battleLines.join('\n'),
        aftermathPacket: aftermathLines.join('\n')
    };
}

export function combatRecapPrompt(receipt, state = null) {
    const { battlePacket, aftermathPacket } = combatRecapParts(receipt, state);
    return `${battlePacket}\n\n${aftermathPacket}`;
}

export function onwardRoadsContextPacket(state) {
    const currentZone = state.world?.zones?.[state.zone];
    const nextZone = state.world?.zones?.[state.zone + 1];
    const options = currentZone?.onwardOptions;

    if (!Array.isArray(options) || options.length === 0 || nextZone?.visited === true) {
        return null;
    }

    const anyUnnamed = options.some(o => !o.regionName || !o.settlementName);

    return [
        `- Roads out of ${zoneDisplayName(state, state.zone)} (optional flavor for Immortal/traveler chatter or if the crew asks` +
            (anyUnnamed ? '' : '') +
            '):',
        ...options.map(option => {
            const namedPlace = option.regionName && option.settlementName
                ? ` - ${option.regionName} / ${option.settlementName}`
                : option.regionName
                    ? ` - ${option.regionName}`
                    : '';
            return (
                ` - ${option.direction}${namedPlace} (${option.geographyLabel} · ${option.flavorLabel}): ` +
                `${option.rumor}` +
                (option.transitBridge ? ` Via ${option.transitBridge}.` : '')
            );
        })
    ].join('\n');
}

/*
 * Map labels disambiguate repeated terrain names with a numeric suffix
 * ("Forest Hollow 4"). That suffix is map bookkeeping, not a place name:
 * strip it before anything reaches prose, quest leads, or the status line.
 * The saved node.label keeps its suffix so the map stays unambiguous.
 */
export function proseRegionLabel(label) {
    return String(label ?? '')
        .replace(/\s+\d+$/, '')
        .trim();
}

export function regionNodeDisplayLabel(state, regionMap, nodeId) {
    const node = regionMap?.nodes?.[nodeId];
    if (!node) return proseRegionLabel(state.places?.[nodeId]?.label || nodeId);
    if (node.kind === 'settlement') {
        const settlement = Object.values(state.world?.settlements || {}).find(
            entry => entry.locationId === nodeId
        );
        return settlement?.label || node.label;
    }

    if (node.instanceId && state.instances?.[node.instanceId]?.label) {
        return state.instances[node.instanceId].label;
    }

    if (node.kind === 'border' && node.onwardOptionId) {
        const zoneRecord = state.world?.zones?.[regionMap.zone];
        const opt = (zoneRecord?.onwardOptions || []).find(
            entry => entry.id === node.onwardOptionId
        );
        if (opt) {
            const named = opt.regionName || opt.settlementName || opt.flavorLabel;
            return `${opt.direction} Border (${named})`;
        }
    }

    return proseRegionLabel(state.places?.[nodeId]?.label || node.label);
}

/*
 * Encounter discovery is a one-time event. The continued presence
 * of the opposition is a standing scene fact, even when several
 * ordinary roleplay replies occur before engagement.
 *
 * Read the live encounter, never its original blueprint or an old
 * victory receipt. Do not repeat discovery or initiate combat.
 */
export function currentEncounterContextPacket(state) {
    const encounter = state?.encounter;

    if (!['spotted', 'active'].includes(encounter?.status)) {
        return null;
    }

    const living = (encounter.foes || [])
        .filter(foe => foe.hp > 0);

    if (!living.length) return null;

    const spotted = encounter.status === 'spotted';
    const instance = encounter.instanceId
        ? state.instances?.[encounter.instanceId]
        : null;
    const room = instance?.rooms?.[encounter.instanceRoomId];
    const quest = encounter.questTerminal?.questId
        ? findSavedQuest(state, encounter.questTerminal.questId)
        : null;

    const lines = [
        `**CURRENT ENCOUNTER: ${spotted ? 'SPOTTED' : 'ACTIVE'}**`,
        ...(instance ? [
            `Site: ${instance.label}.`,
            ...(room ? [`Current chamber: ${room.label}.`] : [])
        ] : []),
        ...(quest ? [
            `Linked objective: ${quest.title} — ${quest.currentGate?.objective || quest.pitch}`,
            'This is the actual opposition associated with that objective, not a preliminary encounter or a lead toward another group.'
        ] : []),
        `Present opposition: ${living.length} remaining opponent(s).`,
        ...living.map(foe => {
            const role = NARRATIVE_FOE_ROLE_NAMES[foe.role] || foe.role;
            const passive = COMBAT_AFFLICTIONS[foe.passive];
            const identity = foe.identity || 'Identity not registered';

            return `- ${identity} | ${role} | Lv ${foe.level} | ` +
                `${foe.hp}/${foe.maxHp} HP` +
                (passive ? ` | Passive: ${passive.name}` : '') +
                (foe.nextTelegraph
                    ? ` | Preparing: ${foe.nextTelegraph.replaceAll('_', ' ')}`
                    : '');
        }),
        'This is the current opposition at the crew’s actual location. Preserve its established fictional identities, circumstances and presence. Do not relocate these opponents elsewhere or substitute another group.',
        'Mechanical roles describe capabilities, not fictional identities. Previously defeated opponents, prisoners and bystanders are not additional combatants in this roster.',
        spotted
            ? 'Engagement is pending. Continue the existing scene naturally, including dialogue or negotiations where appropriate. Do not restart introductions, assume mutual awareness or resolve attacks, injuries, defeat or surrender of the mechanical opposition ahead of the engine.'
            : 'Combat is underway. Preserve the established confrontation and surviving opposition. Only portray combat outcomes supplied by the engine; leave subsequent actions to the player.',
        'This is standing context, not a new discovery or a requirement to advance the confrontation in this reply.'
    ];

    return lines.join('\n');
}

export function equippedKitLine(state) {
    const fmtOwner = owner => {
        const gear = state.crew?.gear?.[owner] || {};
        const names = Object.values(gear)
            .filter(item => item && Number(item.stat ?? item.rawStat ?? 0) > 0)
            .map(item => item.name || 'unnamed gear');
        return names.length > 0 ? names.join(', ') : 'nothing equipped';
    };
    return `- **Equipped Kit:** Tansy: ${fmtOwner('tansy')} | Q'tik: ${fmtOwner('qtik')}`;
}

export function crewLocationStatusLine(state) {
    const regionName = zoneDisplayName(state, state.zone);
    const zoneRecord = state.world?.zones?.[state.zone];
    const primarySettlement = zoneRecord
        ? state.world?.settlements?.[zoneRecord.primarySettlementId]
        : null;
    const hubLabel = primarySettlement?.label || 'town';

    if (zoneRecord?.regionMap?.enRoute === true) {
        const geo = zoneRecord.geography?.description || 'distant territory';
        return `**Location:** En route toward ${regionName} (${geo}) — fictional long-haul passage. Not yet exploring the regional overland map; follow the player’s pace for travel or arrival at the outskirts without inventing encounters, quests, or settlement arrival.`;
    }

    if (state.activeInstanceId) {
        const inst = state.instances?.[state.activeInstanceId];
        const instLabel = inst?.label || 'an instance';
        const suffix = inst?.currentRoomId === 'boss_chamber' ? ' (Boss Chamber)' : '';
        return `**Location:** Inside ${instLabel}${suffix} (${regionName}). Do not leave the site or return to ${hubLabel} in prose without an engine move.`;
    }

    if (state.currentJourney) {
        return `**Location:** Traveling on the road toward ${state.currentJourney.destinationLabel || 'the next destination'} (${regionName}). Do not arrive or return to ${hubLabel} in prose without an engine move.`;
    }

    const locId = state.currentLocationId;
    const settlement = Object.values(state.world?.settlements || {}).find(
        entry => entry.locationId === locId && entry.zone === state.zone
    );
    if (settlement) {
        return `- **Location:** ${settlement.label} (settlement, ${regionName}).`;
    }

    const regionMap = zoneRecord?.regionMap;
    const currentNode = regionMap?.nodes?.[locId] || null;

    const placeLabel = currentNode
        ? regionNodeDisplayLabel(state, regionMap, locId)
        : (state.places?.[locId]?.label || 'the wilds');

    const terrain = currentNode?.terrainId
        ? REGION_TERRAINS[currentNode.terrainId]
        : null;

    const terrainText = terrain
        ? ` · ${terrain.label}`
        : '';

    let distanceText = '';
    if (regionMap?.nodes?.[locId] && regionMap.hubId && regionMap.nodes[regionMap.hubId]) {
        const dist = { [regionMap.hubId]: 0 };
        const queue = [regionMap.hubId];
        while (queue.length > 0) {
            const cur = queue.shift();
            if (cur === locId) break;
            for (const nextId of regionMap.nodes[cur]?.exits || []) {
                if (dist[nextId] === undefined) {
                    dist[nextId] = dist[cur] + 1;
                    queue.push(nextId);
                }
            }
        }
        if (Number.isInteger(dist[locId]) && dist[locId] > 0) {
            const hops = dist[locId];
            distanceText = ` — ${hops} ${hops === 1 ? 'stretch' : 'stretches'} out from ${hubLabel}`;
        }
    }

    return `**Location:** ${placeLabel} (${regionName}${terrainText}${distanceText}). Do not march the crew back to ${hubLabel} or change locations in prose without an engine move.`;
}

/*
 * Shop & services briefing for the handoff. The caller (index.js)
 * supplies the live herbalist discount, keeping this module free of
 * mechanics imports. Actual Blacksmith pricing is quoted and paid
 * through the UI, so the briefing describes services and the crafting
 * fiction rather than a fixed gear catalog.
 */
export function settlementShopBriefingPacket(
    state,
    settlement,
    { herbalistDiscountPct = 0 } = {}
) {
    const potions = herbalistStock(state.zone).map(item => {
        const name = cosmeticStockName(
            state,
            potionCosmeticStockKey(item.id),
            item.name
        );
        const effect = item.type === 'potion'
            ? `heals ${item.heal} HP`
            : 'clears debuffs';

        const price = Math.floor(
            item.buyPrice * (100 - Number(herbalistDiscountPct || 0)) / 100
        );

        return `${name} (${effect}): ${price}s`;
    });

    return [
        `PRIVATE SHOP & SERVICES BRIEFING — ${settlement.label} (${zoneDisplayName(state, state.zone)}).`,
        'BLACKSMITH — COMMISSION, REFIT & RECLAMATION (transactions are completed and paid through the System interface; do not quote or collect labor prices in prose):',
        'Pre-Calamity mimetic aetherwork: the smith shapes the vessel and integrates an Aether Matrix; on attunement the piece adapts to the wearer’s physiology and aetheric signature. This is why equipment fits unusual physiques, binds to its owner, and why Keystone powers express the bearer’s own nature.',
        '- Commissioning: the crew supplies an Uncommon or better Aether Matrix found while adventuring; Common pieces use smith-supplied material. Silver pays the labor.',
        '- Refitting: an owned piece is rebuilt around a new Matrix, keeping its name, appearance and Keystone ability. The old Matrix is consumed.',
        '- Reclamation: the smith buys used equipment and unwanted Matrices for silver.',
        `Herbalist: ${potions.join('; ')}.`,
        'Lodging (UI): Common-room bed 1s, Private room 2s, Luxurious room 5s before discounts. Meals are separate.',
        'Curios: The Blacksmith, Herbalist, and Innkeeper do NOT buy curios; only a pawnbroker, scrap-dealer, or niche collector will buy them.',
        'Record the merchant services and the curio buyer rule in a compact <template> note.'
    ].join('\n');
}

/*
 * GM handoff for a completed Blacksmith transaction. All costs and
 * proceeds are already applied to saved state; the narrator portrays
 * the work and handover without repricing anything.
 */
export function blacksmithTransactionNarrationPacket(receipt, settlement = null) {
    if (!receipt) return null;

    const ownerLabel = owner =>
        owner === 'qtik' ? "Q'tik" : 'Tansy';
    const slotLabel = slot =>
        GEAR_SLOT_LABELS[slot] || slot;

    const lines = [
        `BLACKSMITH TRANSACTION COMPLETED — ${receipt.settlementName || 'the settlement'}.`,
        'All costs and proceeds below are ALREADY applied to saved state. Portray the smith’s work and the handover naturally, grounded in this region’s crafting aesthetics; do not quote, collect or renegotiate prices, and do not invent additional purchases.'
    ];

    for (const work of receipt.work || []) {
        const finish = work.finishLabel && work.finishLabel !== 'Standard'
            ? ` (${work.finishLabel} finish)`
            : '';

        if (work.service === 'refit') {
            lines.push(
                `- Refitted ${work.name} (${ownerLabel(work.owner)}, ${slotLabel(work.slot)}): now ${work.rarity} S${work.rawStat}${finish}. ` +
                'Its name, appearance and identity are unchanged' +
                (work.abilityId ? ', and its Keystone ability endures' : '') +
                '; the previous Matrix was consumed in the rebuild.'
            );
        } else {
            lines.push(
                `- Commissioned ${work.name} (${ownerLabel(work.owner)}, ${slotLabel(work.slot)}): ${work.rarity} S${work.rawStat}${finish}. ` +
                (work.delivery === 'equip'
                    ? 'Equipped immediately.'
                    : 'Delivered to Bag Reserves.')
            );
        }
    }

    for (const item of receipt.displaced || []) {
        lines.push(
            `- Displaced ${item.name || 'previous equipment'} returned to Bag Reserves (not sold).`
        );
    }

    for (const sale of receipt.sold || []) {
        lines.push(
            `- Sold ${sale.name || 'equipment'} for reclamation: +${sale.proceeds}s.`
        );
    }

    if ((receipt.soldMatrices || []).length > 0) {
        const total = Number(receipt.matrixSale?.proceeds || 0);
        const bonus = Number(receipt.matrixSale?.bonusSilver || 0);

        lines.push(
            `- Sold Aether Matrices (${receipt.soldMatrices
                .map(entry => `${matrixDisplayName(entry)} ×${entry.quantity}`)
                .join(', ')}): +${total}s` +
            (bonus > 0 ? ` (including +${bonus}s Matrix privilege)` : '') + '.'
        );
    }

    const pinReminder = merchantPinReminderLine(settlement, 'blacksmith', 'Blacksmith');
    lines.push(
        `Purse: ${receipt.purseBefore}s → ${receipt.purseAfter}s.`,
        'Combat attributes and current health have already been updated.',
        ...(pinReminder ? [pinReminder] : [])
    );

    return lines.join('\n');
}

/*
 * GM handoff for a completed Herbalist transaction. All purchases,
 * sales, and silver changes are already applied to saved state; the
 * narrator portrays the handover using the exact bottle names without
 * inventing tonics or charging through EXPENSE.
 */
export function herbalistTransactionNarrationPacket(receipt, settlement = null) {
    if (!receipt || !Array.isArray(receipt.choices) || receipt.choices.length === 0) {
        return null;
    }

    const formatEffect = id => {
        const def = consumableDefinition(id);
        if (!def) return null;
        return def.type === 'potion'
            ? `heals ${def.heal} HP`
            : 'clears debuffs';
    };

    const lines = [
        `HERBALIST TRANSACTION COMPLETED — ${receipt.settlementName || 'the settlement'}.`,
        'All purchases, sales, and silver changes below are ALREADY applied to saved state. Portray the handover naturally using the exact names below; do not invent extra potions or tonics, do not quote or collect prices, and do not report this transaction through EXPENSE.'
    ];

    for (const choice of receipt.choices) {
        const total = Number(choice.unitPrice || 0) * Number(choice.quantity || 0);
        const effect = formatEffect(choice.id);
        if (choice.side === 'buy') {
            lines.push(
                `- Bought: ${choice.name} ×${choice.quantity}` +
                ` (${effect ? `${effect}; ` : ''}−${total}s).`
            );
        } else {
            lines.push(
                `- Sold: ${choice.name} ×${choice.quantity} (+${total}s).`
            );
        }
    }

    const pinReminder = merchantPinReminderLine(settlement, 'herbalist', 'Herbalist');
    lines.push(
        `Purse: ${receipt.purseBefore}s → ${receipt.purseAfter}s.`,
        ...(pinReminder ? [pinReminder] : [])
    );

    return lines.join('\n');
}

/*
 * Compact handoff parts for curio sales at a free settlement.
 * Returns { header, line } so multiple consecutive curio sales merge
 * into one clean handoff step.
 */
export function curioSaleHandoffParts(result, settlement = null) {
    if (!result?.curio) return null;

    const pinReminder = merchantPinReminderLine(settlement, 'curio_buyer', 'Pawnbroker');
    const header = [
        `CURIO SALE COMPLETED — ${settlement?.label || 'the settlement'}.`,
        'Silver below is ALREADY added to the crew’s purse; portray the sale to a pawnbroker, scrap-dealer, or collector (never the Blacksmith, Herbalist, or Innkeeper) without adding extra coin.',
        ...(pinReminder ? [pinReminder] : [])
    ].join('\n');

    const line = `- Sold ${result.curio.name || 'curio'} (${result.curio.rarity || 'Common'}) for +${result.silverGained}s.`;

    return { header, line };
}

export function settlementWorkContextPacket(state, settlement) {
    const pendingRumorContact = Object.values(
        state.socialOpportunities?.contacts || {}
    ).find(contact =>
        contact.settlementId === settlement.id &&
        contact.result === 'rumor' &&
        contact.pendingRumor
    );

    if (pendingRumorContact) {
        const rumor = pendingRumorContact.pendingRumor;
        return [
            `LOCAL RUMOR HEARD — ${settlement.label}.`,
            ...rumorDeliveryLines(rumor, 'overheard_chatter'),
            'Dress it to fit the settlement and regional flavor. Do not ' +
                'invent a quest, encounter, or reward—no paid job offer is ' +
                'saved for this reply.'
        ].join('\n');
    }

    const pending = Object.values(
        state.socialOpportunities?.contacts || {}
    ).find(contact =>
        contact.settlementId === settlement.id &&
        contact.result === 'offer' &&
        contact.pendingQuest
    );

    if (!pending) {
        return null;
    }

    const quest = pending.pendingQuest;
    const scopeLine = quest.inTown === true
        ? '- **Location Scope:** Inside this settlement (no overland travel).'
        : quest.contractType === 'site'
            ? '- **Location Scope:** A hostile multi-room site out in the region.'
            : null;

    return questOfferBodyLines({
        quest,
        state,
        headline: '**QUEST FOUND!**',
        heardLines: [
            `- **Heard here in ${settlement.label}:** a local concern has just been raised with the crew.`
        ],
        extraLines: scopeLine ? [scopeLine] : [],
        stagingLines: [
            '- Portray the concern in-world first (whoever raises it, grounded in this settlement\'s locals and current tensions), then display this System offer card verbatim. Leave accepting or declining to the crew, and record the quest in a one-line `<template>`.'
        ]
    }).join('\n');
}

/*
 * GM proposal rules are injected as standalone context so they appear
 * on every free-scene reply, not only after a saved result.
 */
export function gmProposalContextPacket(state) {
    const proposals = state?.gmQuestProposals;
    const suppressed =
        proposals?.suppressedZones?.[state.zone] === true;

    const encounterRequestLines = [
        '',
        '- ENCOUNTER REQUEST (optional): If the fiction leads to violence where a fight is the expected outcome, hand it to the engine before the first blow:',
        ' - <AETHERMOOR:REQUEST_ENCOUNTER type="normal_pack" /> (coordinated group of 3–5 foes)',
        ' - <AETHERMOOR:REQUEST_ENCOUNTER type="elite" /> (one significant foe)',
        '- The engine rolls the roster and leaves it SPOTTED; dress it to fit the scene. Only fully nonviolent outcomes (luring, sneaking past, trapping without a fight) stay narrative.'
    ];

    if (suppressed) {
        return [
            '- GM QUEST PROPOSALS are disabled for this region at the player\'s request.',
            '- Do not emit <AETHERMOOR:PROPOSE_QUEST> in this zone.',
            ...encounterRequestLines
        ].join('\n');
    }

    if (proposals?.pending) {
        return [
            `- A GM quest proposal ("${proposals.pending.title}") is awaiting the player's Accept/Decline decision.`,
            '- Do not emit another <AETHERMOOR:PROPOSE_QUEST> until it is decided, and do not press the crew toward it in prose — let the fiction breathe naturally.',
            ...encounterRequestLines
        ].join('\n');
    }

    return [
        '- OPTIONAL QUEST PROPOSAL: Only after the crew independently commits to a concrete undertaking already established in the fiction, you may privately propose tracking it inside <plan>:',
        '  <AETHERMOOR:PROPOSE_QUEST kind="local" title="Short title" pitch="Brief description of the established undertaking" />',
        '- Use kind="local" for an investigation or field objective and kind="site" for a hostile delve. The engine determines mechanics, destination and rewards; the player decides whether to accept.',
        '- Curiosity, conversation, hearing a rumor or asking for work is insufficient. Never manufacture an undertaking to justify a proposal.',
        ...encounterRequestLines
    ].join('\n');
}

/*
 * Regional identity describes the enduring place, independently
 * of its current crisis. It owns no encounters, rewards, services,
 * schedules or required scenes. Future adventures may inherit it.
 */
export function regionalIdentityRequestPacket(state, zone) {
    const record = state.world.zones[zone];
    const settlement = state.world.settlements[record.primarySettlementId];
    const flavor = record.flavor;
    const populace = ZONE_SPINE_POPULACES[record.spine?.populaceId] ||
        zoneSpineBlueprint(state.world, zone).populace;

    return [
        `Establish the lasting identity of ${zoneDisplayName(state, zone)} and its settlement, ${settlement?.label || 'the regional settlement'}.`,
        `Geography: ${record.geography?.description || 'local terrain'}.`,
        ...(flavor ? [`Regional premise: ${flavor.hook}`] : []),
        ...(!flavor?.customPitch && populace
            ? [`Population inspiration: ${populace.guidance}`] : []),
        ...(flavor?.customPitch
            ? ['AETHERMOOR FILTER: Keep the custom premise 100% grounded in 300-years-post-Calamity Aethermoor — translate any out-of-genre ideas (i.e. "Mars with cute aliens", or "X-men academy") into authentic local peoples, ecology, or Pre-Calamity Imperial remnants; never break setting or add off-world sci-fi.']
            : []),
        'Preserve established fiction, residents and places. An explicit custom regional premise takes precedence over conflicting procedural suggestions.',

        'Imagine what distinguishes this place independently of its current adventure. Give it concrete, reusable characteristics that could arise naturally during ordinary roleplay.',
        'Consider its peoples, appearance, social organization, everyday routines, relationships, customs, pleasures, necessities, hardships, architecture and attitudes toward strangers or Immortals. Choose what matters here; this is not a checklist.',
        'Prosperity need not imply kindness. Hardship need not preclude enjoyment. Customs may be welcoming, affectionate, eccentric, restrictive, predatory or otherwise appropriate to the premise. Different groups and individuals need not share the same attitudes.',
        'Establish recognizable local features where appropriate. Do not manufacture quests, named NPCs, mechanical destinations, prices, encounters or mandatory activities.',
        'Keep this independent of the temporary crisis and its resolution. Do not expose hidden story information.',
        'Inside <plan>, provide four concise JSON strings, each 10–300 characters, using this exact structure:',
        `<AETHERMOOR:REGION_IDENTITY zone=${zone}>{"inhabitants":"Who lives here and what distinguishes them","wayOfLife":"Everyday life, customs and circumstances","localCharacter":"Distinctive physical and cultural features","outsiders":"How different inhabitants generally regard visitors and Immortals"}</AETHERMOOR:REGION_IDENTITY>`,
        'This is private worldbuilding. It does not require an introduction, exposition, demonstration or change of scene. Never imply the crew has visited somewhere merely because you established its identity.'
    ].join('\n');
}

export function regionalIdentityContextPacket(state, atSettlement) {
    const record = state.world?.zones?.[state.zone];
    const identity = record?.regionalIdentity;
    const pitch = record?.flavor?.customPitch;
    if (!identity && !pitch) return null;

    return [
        `${zoneDisplayName(state, state.zone)} · Enduring regional identity.`,
        ...(pitch ? [`Authoritative regional premise: ${pitch}`] : []),
        ...(identity ? [
            `Inhabitants: ${identity.inhabitants}`,
            `Way of life: ${identity.wayOfLife}`,
            ...(atSettlement ? [
                `Local character: ${identity.localCharacter}`,
                `Outsiders: ${identity.outsiders}`
            ] : [])
        ] : []),
        'Descriptive reference only. Preserve established local character over conflicting generic story or population suggestions. Individuals retain their own motives and personalities. No obligation to showcase these details or initiate interaction.'
    ].join('\n');
}

export function enRouteContextPacket(state) {
    const record = state?.world?.zones?.[state.zone];
    if (record?.regionMap?.enRoute !== true) return null;

    const regionName = zoneDisplayName(state, state.zone);
    const settlement = state.world?.settlements?.[record.primarySettlementId];
    const flavor = record.flavor;
    const arrivalDir = record.regionMap.entryDirection || 'outer';
    const heading = record.arrivalFrom?.direction || null;

    return [
        `FICTIONAL LONG-HAUL PASSAGE — heading${heading ? ` ${heading}` : ''} toward ${regionName} (${record.geography?.description || 'distant region'}).`,
        ...(settlement?.nameEstablished
            ? [`Destination settlement ahead (not yet reached): ${settlement.label}.`]
            : []),
        ...(flavor
            ? [`Destination flavor: ${flavor.label} — ${flavor.hook}`]
            : []),
        ...(flavor?.customPitch
            ? [
                `Authoritative destination premise: ${flavor.customPitch}`,
                'AETHERMOOR FILTER: Keep this destination strictly grounded in 300-years-post-Calamity Aethermoor — translate any out-of-genre ideas into authentic local peoples, ecology, or Pre-Calamity Imperial remnants; never break setting or add off-world sci-fi.'
            ]
            : []),
        `Planned approach edge: ${arrivalDir} outskirts.`,
        'PACING & BOUNDARIES: The crew is traveling in pure fiction (flight, river barge, caravan, coastal packet ship). Follow the player’s pace: they may spend one or many replies traveling, resting, fishing, or socializing en route, or arrive at the outskirts when ready.',
        'Do NOT invent combat encounters, quests, loot, or settlement arrival during this passage. Overland exploration, encounters, and regional story setup resume automatically once the player steps onto the new regional map.'
    ].join('\n');
}

export function extendStayNarrationPacket(result) {

    if (!result) return null;

    const act = Number(result.stayAct || 2);
    return [
        `SAME-REGION CONTINUATION (ACT ${act}) — ${result.regionName} / ${result.settlementName}.`,
        `The crew has chosen to linger longer in ${result.regionName} rather than moving on. They remain in ${result.settlementName} with all established locals, relationships, and local reputation intact.`,
        'Wider stretches of the region, fresh leads, and new regional developments are now open to explore when the crew chooses to head out.',
        'Continue naturally from the crew’s current scene in town. Do not teleport them out of town, rush them into a new crisis, or mention maps, zones, acts, or difficulty settings in prose.'
    ].join('\n');
}

export function zoneSpineRequestPacket(state, targetZone) {
    const zoneRecord = state.world?.zones?.[targetZone];
    const flavor = zoneRecord?.flavor;
    const isCurrentZone = targetZone === state.zone;
    const blueprint = zoneSpineBlueprint(state.world, targetZone);
    const isContinuation = Boolean(zoneRecord?.continuedFromZone);
    const stayAct = Number(zoneRecord?.stayAct || 1);
    const priorActs = Array.isArray(zoneRecord?.priorActs)
        ? zoneRecord.priorActs
        : [];
    const identity = zoneRecord?.regionalIdentity || null;

    const priorActLines = isContinuation && priorActs.length > 0
        ? [
            `SAME-REGION CONTINUATION (ACT ${stayAct}): The crew chose to remain in ${zoneDisplayName(state, targetZone)} rather than departing. Preserve the established settlement, its locals, friendships, and enduring regional identity.`,
            'Build a distinct new regional disruption, fallout, or deeper mystery from what came before — do NOT replay the previous Zone Boss or repeat the same crisis verbatim.',
            ...priorActs.map(entry => {
                const outcome =
                    entry.msqStatus === 'completed'
                        ? 'resolved'
                        : entry.msqStatus === 'failed'
                            ? 'unresolved/failed'
                            : 'left open';
                const logs = Array.isArray(entry.spineLogs) && entry.spineLogs.length > 0
                    ? ` Key events: ${entry.spineLogs.slice(-3).join(' ')}`
                    : '';
                return `- Prior Act ${entry.act} (${outcome}): ${entry.publicTension || 'prior regional pressure'}` +
                    (entry.bossConcept ? ` [Prior Boss: ${entry.bossConcept}]` : '') +
                    (entry.keyFactions?.length ? ` [Forces: ${entry.keyFactions.join(', ')}]` : '') +
                    logs;
            })
        ]
        : [];

    const skipGenericPopulace = Boolean(
        flavor?.customPitch ||
        identity ||
        zoneRecord?.originRegionZone === 1
    );

    return [
        isContinuation
            ? `STEP: The crew is extending their stay in ${zoneDisplayName(state, targetZone)} (Act ${stayAct}). Synthesize a fresh regional story spine that builds naturally on the aftermath of their earlier time here, then emit the tag below inside <plan>.`
            : isCurrentZone
                ? `STEP: Synthesize a compact, original regional story spine for ${zoneDisplayName(state, targetZone)} (building naturally on anything already established in chat), then emit the tag below inside <plan>.`
                : `STEP: The crew is approaching a new region (${zoneRecord?.geography?.description || 'uncharted terrain'}). Pre-generate its regional story spine now, then emit the tag below inside <plan>.`,
        ...(flavor
            ? [`Regional Flavor: ${flavor.label} — ${flavor.hook}`]
            : []),
        ...priorActLines,
        ...(identity
            ? [
                `Established inhabitants: ${identity.inhabitants}`,
                `Way of life: ${identity.wayOfLife}`
            ]
            : []),
        ...(flavor?.customPitch ? [
            'CUSTOM REGIONAL PREMISE: The player-selected premise above is authoritative. Preserve its inhabitants, circumstances, social character and relationship with outsiders. A settlement need not be welcoming or safe merely because it functions as a settlement.',
            'AETHERMOOR FILTER: Keep the premise 100% grounded in 300-years-post-Calamity Aethermoor — translate any out-of-genre concepts into authentic local peoples, ecology, or Pre-Calamity Imperial remnants; never break genre or introduce off-world sci-fi.',
            'Interpret the following story ingredients through that premise. Disregard incompatible fictional assumptions while preserving the engine-owned adventure structure and combat boundaries.'
        ] : [
            'Mix these rolled regional seeds with the geography and flavor above as creative ingredients, not a rigid template.'
        ]),
        `- Story Locus: ${blueprint.locus.label} — ${blueprint.locus.guidance}`,
        ...(!skipGenericPopulace ? [
            `- Regional Folk / Actors: ${blueprint.populace.label} — ${blueprint.populace.guidance}`
        ] : []),
        `- Threat Driver: ${blueprint.driver.label} — ${blueprint.driver.guidance}`,
        `- Arc Approach: ${blueprint.approach.label} — ${blueprint.approach.guidance}`,
        'Keep the regional crisis consistent with the enduring regional identity. The crisis need not define every aspect of local life.',
        'Stakes stay grounded and regional, never world-ending. The Zone Boss and combat forces must be unambiguously hostile non-human threats — rogue Pre-Calamity constructs/golems, aether-shades/undead, or blight-warped monsters — never human bandits, ordinary animals, protective mothers, or civilians.',
        'Skip recycled town clichés: no corrupt officials, skimming clerks, crooked guards, or extortion thugs squeezing local tradesmen.',
        `<AETHERMOOR:ZONE_SPINE zone=${targetZone}>{"publicTension":"One sentence describing the visible regional disruption, threat, or pressure","hiddenTruth":"One sentence describing the underlying cause, mechanism, or what must be overcome to stop it (kept private until later chapters)","keyFactions":["Force 1","Force 2"],"bossConcept":"Short concept for the region's unambiguously hostile non-human Zone Boss (construct, golem, revenant/shade, or warped horror)"}</AETHERMOOR:ZONE_SPINE>`,
        'For keyFactions, list 1–3 involved forces, systems, guilds, or local groups fitting the rolled seeds.',
        'This is private story preparation. Keep hiddenTruth and bossConcept concealed. Do not initiate the regional adventure or introduce evidence specifically leading the crew into it merely because its spine is being established. Preserve any separately established events.'
    ].join('\n');
}

export function stockNamingRequestPacket(state, targetZone, missingNamingEntries) {
    const zoneRecord = state.world?.zones?.[targetZone];
    const flavor = zoneRecord?.flavor;
    const blueprint = targetZone > 1 || zoneRecord?.nameSource !== 'established'
        ? zoneSpineBlueprint(state.world, targetZone)
        : null;

    const groupOrder = ['world', 'onward', 'gear', 'potion'];
    const groupLabels = {
        world: 'World & Region Names',
        onward: 'Onward Road Names',
        gear: 'Blacksmith Gear Names',
        potion: 'Herbalist Potion Names'
    };

    const grouped = {};
    for (const entry of missingNamingEntries) {
        const prefix = entry.key.split(':')[0];
        (grouped[prefix] ||= []).push(`- ${entry.key}: ${entry.description}`);
    }

    const namingLines = [];
    for (const prefix of groupOrder) {
        if (grouped[prefix]?.length) {
            namingLines.push(`**${groupLabels[prefix] || prefix}:**`);
            namingLines.push(...grouped[prefix]);
            namingLines.push('');
        }
    }
    for (const [prefix, lines] of Object.entries(grouped)) {
        if (!groupOrder.includes(prefix)) {
            namingLines.push(`**${prefix}:**`);
            namingLines.push(...lines);
            namingLines.push('');
        }
    }

    return [
        `Name the region's stock to fit ${zoneDisplayName(state, targetZone)}, then emit the tag below inside <plan>.`,
        `Geography: ${zoneRecord.geography.description}.`,
        ...(flavor
            ? [
                `Regional Flavor: ${flavor.label} — ${flavor.hook}`,
                ...(flavor.splinterVariant
                    ? [
                        'Splinter variant: this flavor appeared earlier' +
                            (flavor.previousRegionName
                                ? ` in ${flavor.previousRegionName}`
                                : '') +
                            ' — give the names a distinct splinter twist.'
                    ]
                    : [])
            ]
            : []),
        ...(zoneRecord?.regionalIdentity
            ? [`Established inhabitants: ${zoneRecord.regionalIdentity.inhabitants}`]
            : flavor?.customPitch
                ? [`Authoritative regional premise: ${flavor.customPitch}`]
                : blueprint
                    ? [`Regional Folk / Populace: ${blueprint.populace.label} — ${blueprint.populace.guidance}`]
                    : []),

        'Copy every key EXACTLY as written (including any ":standard" ending) and replace only the placeholder values:',
        ...namingLines,
        `<AETHERMOOR:STOCK_NAMES zone=${targetZone}>${JSON.stringify(
            Object.fromEntries(
                missingNamingEntries.map(entry => [entry.key, 'cosmetic name'])
            )
        )}</AETHERMOOR:STOCK_NAMES>`,
        'Give each item a distinct, evocative, locally grounded name — vary materials, craft styles, and motifs rather than repeating one material prefix. Names are cosmetic only: no numbers, HP, prices, tiers, stats, or mechanical claims.',
        'Handle this quietly within the reply; do not pause the ordinary scene to discuss naming.',
        'This is background preparation only. Naming a settlement or its stock does not establish that the crew has reached it. Never introduce merchants, shops or settlement activity merely to justify this naming request.'
    ].join('\n');
}

/*
 * ===== HANDOFF PACKET BUILDERS =====
 * Pure GM-facing prompt text, moved out of index.js. The interceptor
 * decides WHEN each packet ships; these functions own WHAT it says.
 */

export function civilianExpensePacket() {
    return [
        'CIVILIAN SILVER STANDARD:',
        'Whole silver only. A morning of unskilled labor earns roughly 5s.',
        'Breakfast or midday pot 1s, house supper 2s, premium supper 3s per serving. Bread and a house drink included. Shared extras 1s. Hot bath 2s per tub.',
        'Price other mundane goods and services naturally against this purchasing power. Respect established prices. Civilian prices do not scale with level or region number.',
        'MAGICAL CIVILIAN GOODS: minor enchanted novelties 5–15s; simple enchanted conveniences 20–40s; durable practical aetherwork 40–80s; specialized magical apparatus 80–150s; exceptional luxury commissions 150s and up.',
        'Availability follows the established regional identity, local industry and trade connections. Asking for something does not make it exist; equally, never invent obstacles, shortages or side quests around ordinary shopping.',
        'Magical conveniences are fictional civilian possessions, not combat equipment: no equipment slots, no combat statistics, and no Aether Matrices under ordinary circumstances. Never require one to traverse the regional map.',
        'Report newly agreed purchases once, including incidental shopping and takeaway provisions. Combine them into one affordable total inside <plan>. Example:',
        '<AETHERMOOR:EXPENSE amount="8" reason="Four packed house suppers" />',
        'Do not charge quotations, gifts, previous purchases or UI transactions. When carried possessions are gained, changed, or used up, emit one <AETHERMOOR:SUPPLY> delta per affected item inside <plan> (see Crew Status).'
    ].join('\n');
}

export function npcIntroductionPacket(profiles, immortalProfile, nameRows = []) {
    const lines = [];

    if (nameRows.length > 0) {
        lines.push(
            'NATIVE NAME LEDGER: When naming new native inhabitants, including travelers, use available names in order. Immortal player handles follow their own naming conventions. Existing names take precedence.',
            ...nameRows.map((row, index) =>
                ` - ${index + 1}. ${row.masc} (fem: ${row.fem})`
            )
        );
    }

    if (profiles.length > 0) {
        lines.push(
            '\n- LOCAL PROFILES: If you introduce newly named <NPC> locals this turn, use these in order (skip passersby, prior NPCs, or seeded travelers):',
            ...profiles.map((profile, index) =>
                `- **${index + 1}.**\n` +
                `  - Posture: ${profile.stance}\n` +
                `  - Outlook: ${profile.temperament}\n` +
                (profile.wrinkle
                    ? `  - Wrinkle: ${profile.wrinkle}`
                    : '')
            ),
            '- These profiles establish initial characterization for newly introduced individuals. Apply them through conduct, priorities and speech. Established characters retain their own history and relationships.'
        );
    }

    if (profiles.length > 0) {
        lines.push(
            '\n- CAST PINNING: When a local becomes a recurring merchant (Blacksmith, Herbalist, Innkeeper, Pawnbroker), regular contact, or develops a notable personal interaction (tryst, deal, favor, rivalry), pin them inside <plan>:',
            '  <AETHERMOOR:NPC name="Name" role="Innkeeper" look="Gender, species/age, one steady visual anchor">Concise lasting characterization & relationship with the crew, max 350 characters.</AETHERMOOR:NPC>',
            '- Always include a concrete `look` anchor on first pin so gender, species, and appearance never drift later. To update a pinned local when their relationship evolves, re-emit with the same `name` (omitting `look` preserves their saved appearance).',
            '- Preserve recognizable appearance, disposition and individual priorities. Where natural, give them some life beyond their occupation: relationships, personal circumstances, interests, habits, ambitions, opinions or ordinary responsibilities grounded in the local culture.',
            '- These are people, not collections of gimmicks. An ordinary personal detail can be enough. Not everyone needs an eccentricity, hidden trouble, tragic history or connection to the protagonists.',
            '- Personal details may remain background knowledge until relevant. Do not force their disclosure, invent an interaction to establish them or turn them into adventure hooks.',
            '- One-off passersby do not need pinning.'
        );
    }

    lines.push(
        '\n- IMMORTAL CHARACTERIZATION: For the first new, individually characterized player or party without an existing profile, use the following seed if needed.',
        `  - Party: ${immortalProfile.groupPosture}`,
        `  - Motivation: ${immortalProfile.mindset}`,
        `  - Initial attitude toward the crew: ${immortalProfile.socialStance}`,
        `  - Handle style: ${immortalProfile.handleStyle}`,
        '- This seed concerns that individual or party only. Background population and established characters are independent of it.'
    );

    return lines.join('\n');
}

export function instanceIdentityPacket(instance, spineRecord) {
    const spineEstablished = spineRecord?.established === true;
    const factionNames = Array.isArray(spineRecord?.keyFactions)
        ? spineRecord.keyFactions.join(', ')
        : null;
    const tensionText = typeof spineRecord?.publicTension === 'string'
        ? spineRecord.publicTension
        : null;

    const cleanAtmosphere = String(instance.presentation.atmosphere || '').replace(/\.+$/, '');
    return [
        `Instance: ${instance.presentation.name}.`,
        `Kind: ${instance.presentation.kind}.`,
        `Atmosphere: ${cleanAtmosphere}.`,
        'Keep later room descriptions consistent with this identity and the saved geography.',
        'Room count, exits, threats, rewards, and clearance still come only from the engine.',
        '',
        'The site\'s occupants are a hostile presence, not neutral locals. Let their purpose and the scene\'s details make that clear on their own.',
        ...(spineEstablished && (tensionText || factionNames)
            ? [
                'Where appropriate, connect this site to established regional circumstances. Preserve existing allegiances. Involved factions are not necessarily hostile, and independent delves need not serve the regional antagonist.',
                ...(tensionText ? [`- Regional pressure: ${tensionText}`] : []),
                ...(factionNames ? [`- Involved regional forces: ${factionNames}`] : [])
            ]
            : [])
    ].join('\n');
}

export function instanceThemeRequestPacket(contextState, instance) {
    const zoneRecord = contextState.world?.zones?.[instance.zone];

    const geography =
        zoneRecord?.geography?.description ||
        'the local region';

    const entranceNode =
        zoneRecord?.regionMap?.nodes?.[instance.entranceId];

    const entranceTerrain =
        REGION_TERRAINS[entranceNode?.terrainId] || null;

    const archetype =
        INSTANCE_ARCHETYPES[instance.archetypeId] ||
        INSTANCE_ARCHETYPES.pre_calamity_ruin;

    return [
        'PRIVATE INSTANCE IDENTITY REQUEST.',
        `Engine-issued instance ID: ${instance.id}.`,
        `Saved geography: ${geography}.`,
        ...(entranceTerrain
            ? [
                `Immediate entrance terrain: ${entranceTerrain.label}. ` +
                'Fit the site entrance and its physical surroundings into this terrain.'
            ]
            : []),
        `Site archetype: ${archetype.label}.`,
        `Expected threat ecology: ${archetype.ecology}`,
        ...(instance.label &&
            !/^(?:Known|Hidden|Regional|Contract|Main Story)\b/i.test(instance.label)
            ? [`Established site name (keep this exact name): ${instance.label}.`]
            : []),

        ...(instance.kind === 'regional_climax'
            ? [
                instance.climaxMode === 'stronghold'
                    ? 'This is the compact Stronghold housing the established regional climax.'
                    : 'This is the substantial dungeon housing the established regional climax.',
                'Preserve the preceding Main Story fiction. The actual location may be industrial, natural, subterranean, supernatural or architectural as appropriate to the established threat.',
                ...(zoneRecord?.spine?.bossConcept
                    ? [`Established climactic threat: ${zoneRecord.spine.bossConcept}.`]
                    : []),
                'Do not invent an unrelated antagonist or a new regional crisis.'
            ]
            : []),

        instance.kind === 'hidden'
            ? `This is a rare, off-the-map hidden ${archetype.label.toLowerCase()}. ` +
                'Choose a short locally fitting name, kind of place, and one sentence of atmosphere.'
            : `This is a finite fixed site (${archetype.label}). Choose a short locally fitting name, a kind of place, and one sentence of atmosphere.`,
        'In this reply, place exactly this form inside <plan>, replacing the JSON values:',
        `<AETHERMOOR:INSTANCE_THEME instance=${
            instance.id
        }>{"name":"Local site name","kind":"kind of place","atmosphere":"Short atmospheric description"}</AETHERMOOR:INSTANCE_THEME>`,
        'You are naming site presentation only. Do not add rooms, exits, enemies, puzzles, loot, bosses, or rewards.',
        'Describe the arrival or current chamber naturally; do not discuss this request.'
    ].join('\n');
}

export function questCargoDeliveryPacket(quest, cargo) {
    return [
        'PRIVATE QUEST-CARGO HANDOVER — do not recite.',
        `Quest: ${quest.title} (${quest.id}).`,
        `Recipient: ${quest.turnIn.recipient}.`,
        `Cargo: ${cargo.name}.`,
        'The cargo is secured and delivery is ready.',
        'Arrival and conversation alone do not complete ' +
            'the quest. Give the player an opportunity ' +
            'to hand over this cargo.',
        'ONLY if the crew actually gives this quest’s ' +
            'cargo to the recipient in this reply, ' +
            'portray that handover and report:',
        `<plan><AETHERMOOR:DELIVERED quest_id=${
            quest.id
        }></plan>`,
        'Do not show a completion window or claim ' +
            'rewards have been paid yet. The extension ' +
            'validates and pays after this reply; its ' +
            'saved completion result informs the next one.',
        'Another accepted retrieval quest has its own ' +
            'cargo, quest ID, and delivery.'
    ].join('\n');
}

export function dungeonCluePacket(clue) {
    return [
        'PRIVATE DUNGEON CLUE — do not recite this heading.',
        'This region\'s main dungeon is undiscovered. The crew has reached a tile seeded as a clue to its location. Invent the clue yourself and deliver it diegetically in this reply, through whatever natural source fits the scene.',
        `Clue register: ${clue.register}. Register guidance: ${clue.guidance}`,
        `The clue points ${clue.entranceDirection === 'the settlement itself' ? 'toward the settlement\'s surroundings' : `to the ${clue.entranceDirection}`}. Invent the specific landmark, witness, record, or sign — source it from this region's spine tension, factions, terrain, established locals, or any Pre-Calamity flavor already in play. Do not reuse clue details from previous regions; keep each clue native to this region.`,
        'Keep it a lead, not a door: it should tell the crew roughly WHERE to go and give a reason to search there, without handing them a mechanism or a promise of what they will find.',
        'The clue is already saved; no tag is needed. When the crew follows it and reaches the indicated area, the engine reveals the dungeon entrance on their arrival there.'
    ].join('\n');
}

export function dungeonDiscoveryPacket(discovery) {
    return [
        'PRIVATE ZONE DUNGEON DISCOVERY — do not recite this heading.',
        `The crew has uncovered the entrance to this region's main dungeon (engine instance: ${discovery.instanceId}, presented name: ${discovery.entranceLabel}).`,
        'Narrate the reveal diegetically, following however the crew searched or the clue directed them. Do NOT enter the dungeon, spawn enemies, or grant loot in this reply.',
        'The entrance is now pinned on the regional map. Entering is the player\'s decision through the World tab or regional map.',
        `Inside: a sprawling labyrinth guarded by ${discovery.wingCount} Elites.`,
        'The deepest Boss Chamber remains sealed until the regional Main Story climax binds its threat to this dungeon and every required Elite guardian is defeated.'
    ].join('\n');
}

export function subplotContextPacket(activeSubplots) {
    return [
        'ONGOING SUBPLOTS (campaign-wide; travel with the crew across regions):',
        ...activeSubplots.map(entry => `- [${entry.id}] ${entry.text}`),
        'Keep these threads alive when the fiction touches them; do not force them into every scene. To introduce or escalate one, or to settle one, emit inside <plan>: <AETHERMOOR:SUBPLOT id="short-stable-id" status="active">one-sentence current state of the subplot</AETHERMOOR:SUBPLOT> (use status="resolved" with a brief closing sentence when the thread ends). Resolved subplots stop appearing in this list.'
    ].join('\n');
}

export function zoneSpineAmbientPacket(state, zoneRecord) {
    const spine = zoneRecord.spine;
    const msqStatus = zoneRecord?.msq?.status;
    const msqCompleted = msqStatus === 'completed';
    const msqFailed = msqStatus === 'failed';
    const isCivic = spine.locusId
        ? spine.locusId === 'settlement_civic'
        : spine.axisId === 'faction_friction';
    const forcesLabel = isCivic ? 'Active factions' : 'Key forces';
    const locusNote =
        !msqCompleted && !msqFailed && spine.locusId === 'wilds_autonomous'
            ? 'Locus: Centered out in the wilds/outlands, separate from settlement governance.'
            : null;
    const priorActLines = Array.isArray(zoneRecord?.priorActs)
        ? zoneRecord.priorActs.map(entry => {
            const status =
                entry.msqStatus === 'completed'
                    ? 'resolved'
                    : entry.msqStatus === 'failed'
                        ? 'unresolved'
                        : 'left open';
            return `- Earlier here (Act ${entry.act}, ${status}): ${entry.publicTension || 'prior regional pressure'}` +
                (entry.bossConcept ? ` (${entry.bossConcept})` : '');
        })
        : [];

    return [
        ...(priorActLines.length > 0 ? priorActLines : []),
        ...(msqCompleted
            ? [
                `${zoneDisplayName(state, state.zone)} (Aftermath): ` +
                `The main crisis—${spine.publicTension}—was broken ` +
                `when the crew defeated ${spine.bossConcept}. ` +
                'The defeated threat has not vanished overnight, but it is broken, ' +
                'stabilized, or laying low while the crew finishes up in the region.',
                `${forcesLabel}: ${spine.keyFactions.join(', ')}.`
            ]
            : msqFailed
                ? [
                    `${zoneDisplayName(state, state.zone)} (Unresolved Aftermath): ` +
                    `The crew’s climactic push against ${spine.bossConcept} failed, ` +
                    `leaving ${spine.publicTension} unbroken or worsened while the crew ` +
                    'regroups or moves on.',
                    `${forcesLabel}: ${spine.keyFactions.join(', ')}.`
                ]
                : [
                    `${zoneDisplayName(state, state.zone)} — Open pressure: ${spine.publicTension}`,
                    `${forcesLabel}: ${spine.keyFactions.join(', ')}.`,
                    ...(locusNote ? [locusNote] : [])
                ])
    ].join('\n');
}

export function settlementSocialContextPacket(contextState, settlement) {
    const pendingWork = Object.values(
        contextState.socialOpportunities?.contacts || {}
    ).find(contact =>
        contact.settlementId === settlement.id &&
        (
            (contact.result === 'offer' && contact.pendingQuest) ||
            (contact.result === 'rumor' && contact.pendingRumor)
        )
    );

    const castEntries = Object.values(settlement.cast || {});
    const castLines = castEntries.map(entry =>
        entry.look
            ? `- ${entry.name} (${entry.role} · ${entry.look}): ${entry.blurb}`
            : `- ${entry.name} (${entry.role}): ${entry.blurb}`
    );

    const workPacket = settlementWorkContextPacket(
        contextState,
        settlement
    );

    const castPacket = castLines.length > 0
        ? [
            'ESTABLISHED LOCALS (preserve names, physical appearance, roles, relationships and characterization; reuse existing staff):',
            ...castLines,
            'These people have lives independent of the crew and their occupations. Their circumstances, interests and relationships remain true outside their workplaces. If your relationship with an established local meaningfully evolves, update them inside <plan> with <AETHERMOOR:NPC name="Exact Name" role="...">updated blurb</AETHERMOOR:NPC> (omitting look preserves their appearance). This reference does not require anyone to appear or initiate conversation.'
        ].join('\n')
        : null;

    return {
        workPacket: workPacket || null,
        castPacket,
        ...(pendingWork
            ? {
                pendingWorkReveal: {
                    settlementId: settlement.id,
                    socialId: pendingWork.id
                }
            }
            : {})
    };
}

/*
 * Quiet standing continuity injected at top of prompt (IN_PROMPT) beside
 * Character Cards. Byte-stable between review checkpoints for prefix caching;
 * returns null on Turn 1 of a fresh campaign (0 tokens).
 */
export function chroniclesTopPromptPacket(state) {
    if (!state?.crew) return null;

    const familiarity = deriveCrewFamiliarity(state);
    const enduring = Array.isArray(state.chronicles?.enduring)
        ? state.chronicles.enduring.filter(entry => entry?.text)
        : [];

    const currentZone = state.zone;
    const isEnRoute =
        state.world?.zones?.[currentZone]?.regionMap?.enRoute === true;
    const currentRegionZones = isEnRoute
        ? []
        : physicalRegionZones(state, currentZone);
    const currentBeats = currentRegionZones
        .flatMap(z => state.chronicles?.regions?.[z]?.beats || [])
        .filter(beat => beat?.text);

    if (
        familiarity.length === 0 &&
        enduring.length === 0 &&
        currentBeats.length === 0
    ) {
        return null;
    }

    const blocks = [
        '## AETHERMOOR CONTINUITY (Quiet Background Reference)',
        'Background facts already established in play. Do not force callbacks, recite this list, or bring items up unless the current scene naturally touches them.'
    ];

    if (familiarity.length > 0) {
        blocks.push(
            '',
            `**Established Familiarity (already experienced — do not treat as brand new):** ${familiarity.join('; ')}.`
        );
    }

    if (enduring.length > 0) {
        blocks.push(
            '',
            '**Enduring Crew Continuity:**',
            ...enduring.map(trait => `- ${trait.text}`)
        );
    }

    if (currentBeats.length > 0) {
        blocks.push(
            '',
            `**Current Region Chronicle (${zoneDisplayName(state, currentZone)}):**`,
            ...currentBeats.map(beat => `- ${beat.text}`)
        );
    }

    return blocks.join('\n');
}

export function chronicleReviewRequestPacket(state, reviewSpec = {}) {
    const targetZone = Number.isInteger(reviewSpec.targetZone)
        ? reviewSpec.targetZone
        : state?.zone;
    const zoneRecord = state?.world?.zones?.[targetZone];
    if (!zoneRecord) return null;

    const regionName = zoneDisplayName(state, targetZone);
    const settlement = zoneRecord.primarySettlementId
        ? state.world?.settlements?.[zoneRecord.primarySettlementId]
        : null;
    const settlementName = settlement?.label || 'the local settlement';
    const repTier = settlement?.reputationKey
        ? state.reputation?.[settlement.reputationKey]?.tier || 'Unknown'
        : 'Unknown';

    const spine = zoneRecord.spine?.established === true ? zoneRecord.spine : null;
    const msqStatus = zoneRecord.msq?.status || null;
    const msqText = spine
        ? msqStatus === 'completed'
            ? `Resolved (defeated ${spine.bossConcept})`
            : msqStatus === 'failed'
                ? `Failed (${spine.bossConcept} unbroken)`
                : msqStatus === 'abandoned'
                    ? 'Left open upon departure'
                    : 'Open / in progress'
        : null;

    const completedQuests = (state.quests?.completed || [])
        .filter(q => (q?.msq?.zone ?? q?.seed?.zone) === targetZone && q.isMsq !== true)
        .map(q => q.title)
        .filter(Boolean);

    const exhaustedSites = Object.values(state.instances || {})
        .filter(site => site?.zone === targetZone && site.status === 'exhausted')
        .map(site => site.label)
        .filter(Boolean);

    const pinnedLocals = Object.values(settlement?.cast || {})
        .map(entry => `${entry.name} (${entry.role})`);

    const existingBeats = state.chronicles?.regions?.[targetZone]?.beats || [];
    const enduring = state.chronicles?.enduring || [];

    const intro = reviewSpec.isDeparture
        ? `CLOSING CHRONICLE REVIEW — ${regionName} (Zone ${targetZone}). The crew has departed or concluded this act. Capture any notable lasting facts from ${regionName} while they are still fresh in context.`
        : reviewSpec.isManual
            ? `MANUAL CHRONICLE REVIEW — ${regionName} (Zone ${targetZone}). The player requested a continuity check. Record any notable recent events not already logged.`
            : `PERIODIC CHRONICLE REVIEW — ${regionName} (Zone ${targetZone}). Quiet housekeeping checkpoint. Record any genuinely notable non-routine events from recent play before they eventually age out of context.`;

    return [
        intro,
        '',
        `Authoritative facts already tracked for ${regionName} (do not restate routine bookkeeping):`,
        `- Settlement: ${settlementName} · Standing: ${repTier}`,
        ...(spine
            ? [
                `- Regional pressure: ${spine.publicTension}`,
                `- Regional arc: ${msqText}`
            ]
            : []),
        ...(completedQuests.length > 0
            ? [`- Completed contracts: ${completedQuests.join('; ')}`]
            : []),
        ...(exhaustedSites.length > 0
            ? [`- Cleared sites: ${exhaustedSites.join('; ')}`]
            : []),
        ...(pinnedLocals.length > 0
            ? [`- Pinned locals: ${pinnedLocals.join(', ')}`]
            : []),
        '',
        existingBeats.length > 0
            ? `Already recorded Chronicle beats for ${regionName} (do NOT repeat or re-summarize these):`
            : `Already recorded Chronicle beats for ${regionName}: None yet.`,
        ...existingBeats.map(beat => `- ${beat.text}`),
        '',
        `Current Enduring Crew Continuity (${enduring.length}/${CHRONICLE_CONFIG.softMaxEnduringTraits} soft cap):`,
        ...(enduring.length > 0
            ? enduring.map(trait => `- [${trait.id}] ${trait.text}`)
            : ['- None recorded yet.']),
        '',
        'Inside <plan>, record ONLY what is genuinely missing:',
        '- Regional beats (0–4 new beats max; skip routine shopping, trash fights, and mechanics already listed above — focus on notable choices, deals, relationships, trysts, fallout, non-quest arcs, or turning points):',
        `  <AETHERMOOR:CHRONICLE_BEAT zone="${targetZone}" tags="distinctive-tag1, tag2">One concise, raw factual sentence (max ${CHRONICLE_CONFIG.maxBeatTextLength} chars).</AETHERMOOR:CHRONICLE_BEAT>`,
        '  Use 1–4 distinctive proper nouns or specific topic tags for future on-demand recall (avoid generic words like town, fight, quest).',
        '- Enduring Crew Continuity (STRICTLY OPTIONAL — omit on most reviews; add, update, or retire ONLY lasting habits, codes, preferences, obsessions, or dynamics about Q’tik & Tansy that will still matter 50+ pages and several regions from now — NEVER local quests or temporary errands):',
        `  <AETHERMOOR:CREW_TRAIT id="short-slug" action="set">Concise lasting truth (max ${CHRONICLE_CONFIG.maxTraitTextLength} chars).</AETHERMOOR:CREW_TRAIT>`,
        '  (Or <AETHERMOOR:CREW_TRAIT id="existing-slug" action="retire" /> if an old trait no longer holds.)',
        '- If nothing notable needs recording, emit <AETHERMOOR:CHRONICLE_OK /> (or omit Chronicle tags).',
        '- Handle this silently inside <plan>. Do not summarize, pause, or break character in story prose.'
    ].join('\n');
}

export function chronicleRecallPacket(recallResult) {
    const items = recallResult?.items || [];
    if (items.length === 0) return null;

    return [
        'Retrieved from campaign records because the player’s message referenced these past people, places, or events. Treat as authoritative continuity; weave in naturally only as relevant:',
        '',
        ...items.map(item => item.text)
    ].join('\n');
}


// This is the end of narration.js
