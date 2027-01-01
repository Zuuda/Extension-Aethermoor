// This is the start of ui.js
import { getContext } from '../../../extensions.js';
import {
    WORLD_GEOGRAPHY,
    WORLD_FLAVORS,
    REGION_LAYOUTS,
    REGION_TERRAINS,
    AETHERMOOR_ACHIEVEMENTS,
    AETHER_MATRIX_CATALOG
} from './data.js';

import {
    assert,
    clone,
    derived,
    nextXp,
    zoneDisplayName,
    ZONE_DIFFICULTIES,
    zoneBaseLevel,
    zoneEquipmentLevel,
    enemyTier,
    TANSY_SLOTS,
    QTIK_SLOTS,
    gearBonus,
    equippedTrinket,
    trinketBudget,
    magpieSalvageProfile,
    SHADOW_UNLOCK_LEVEL,
    QTIK_AWAKENING_LEVEL,
    qtikMaxStunCharges,
    qtikMaxIcePatchCharges,
    SHADOW_TYPE_LABELS,
    shadowTierFromLevel,
    shadowSummaryText,
    shadowMechanics,
    achievementBonuses,
    achievementPrivileges,
    achievementPrivilegeRows,
    amountWithPercentageBonus,
    blacksmithDiscountPct,
    landmarkProgress,
    formatAchievementBonus,
    consumableDefinition,
    herbalistStock,
    consumableDisplayName,
    supplyEntries,
    cosmeticStockName,
    potionCosmeticStockKey,
    LOOT_RARITY_INFO,
    lootStatFromRarity,
    combatFoeLabel,
    availableEquipmentFinishes,
    matrixDisplayName,
    tradeListingCapacity
} from './core.js';

import {
    escapeSystemLogHtml,
    GEAR_SLOT_LABELS,
    gearSlotLabel,
    formatGearLabel,
    questSalvageDisplay,
    TRADE_MARKET_LABELS,
    COMBAT_AFFLICTIONS,
    COMBAT_DAMAGE_NAMES,
    COMBAT_VITALITY_NAMES,
    combatTacticalReport
} from './narration.js';

/*
 * The status strip reads saved mechanics only. It does not infer values
 * from narration, change campaign state, or trigger a save.
 */
export function aethermoorStatusReadouts(state) {
    const crew = state.crew;
    const stats = derived(crew);

    return [
        { key: 'level', text: `Level: ${crew.level}` },
        { key: 'xp', text: `XP: ${crew.xp}/${nextXp(crew.level)}` },
        {
            key: 'qtik',
            text: `Q'tik HP: ${crew.qtik.hp}/${stats.qtikMaxHp}`
        },
        {
            key: 'tansy',
            text: `Tansy Shadow-Veil: ${crew.tansy.hp}/${stats.tansyMaxHp}`
        },
        { key: 'silver', text: `Silver: ${crew.purse}s` }
    ];
}

export function createAethermoorUi(api) {
    const {
        AETHERMOOR_METADATA_KEY,
        AETHERMOOR_DEBUG_KEY,
        AETHERMOOR_DEBUG_LIMIT,
        INN_SERVICES,
        AETHERMOOR_INSTANCE_COMMAND,
        AETHERMOOR_MOVE_COMMAND,
        AETHERMOOR_EXPLORE_COMMAND,
        runStoredMechanic,
        resetAethermoorCampaign,
        reportAethermoorError,
        ensureQuestJournal,
        freeZoneSettlement,
        settlementRepDiscount,
        resolveVendorAction,
        resolveShadowDeckAction,
        normalizeEncounterPotionUses,
        telegraphLabel,
        telegraphEffects,
        passiveAttackPenalty,
        packTacticDefinition,
        isInstanceRoomBlocked,
        findInstancePath,
        findRegionPath,
        canSyncLocation,
        regionNodeDisplayLabel,
        shortestRoute,
        routeNodeId,
        destinationCommand,
        exploreRegionCommand,
        instanceCommand,
        saveNarrationDebugChange,
        isHandoffsPaused,
        setHandoffsPaused
    } = api;

    const aethermoorContractNotifications = [];
    let aethermoorContractNotificationBusy = false;
    let aethermoorContractNotificationEpoch = 0;

    function clearAethermoorContractNotifications() {
        aethermoorContractNotificationEpoch++;
        aethermoorContractNotifications.length = 0;
        aethermoorContractNotificationBusy = false;
        document.getElementById('aethermoor_contract_popup')?.remove();
        document.getElementById('aethermoor_shadow_imprint_popup')?.remove();
        document.getElementById('aethermoor_loot_popup')?.remove();
    }
   
    function scheduleAethermoorContractNotifications(before, after, metadata, options = {}) {
        const oldJournal = ensureQuestJournal(clone(before));
        const newJournal = ensureQuestJournal(clone(after));
        const skipOffers = new Set(options.skipOfferedQuestIds || []);

        const oldOffers = new Set(
            oldJournal.offered.map(quest => quest.id)
        );
        const oldAccepted = new Map(
            oldJournal.accepted.map(quest => [quest.id, quest])
        );
        const oldCompleted = new Set(
            oldJournal.completed.map(quest => quest.id)
        );

        const notices = [];

        const justClearedCombat =
            after?.encounter?.status === 'cleared' &&
            before?.encounter?.status !== 'cleared';
        const victoryReceipt = justClearedCombat
            ? after.encounter?.victoryReceipt
            : null;
        if (
            victoryReceipt &&
            victoryReceipt.encounterId === after.encounter.id &&
            Array.isArray(victoryReceipt.loot) &&
            victoryReceipt.loot.length > 0
        ) {
            notices.push({
                type: 'loot',
                heading: 'System Log // Combat Loot',
                rightText: 'Victory',
                accent: '#4da6ff',
                items: clone(victoryReceipt.loot),
                xp: Number(victoryReceipt.xp || 0),
                silver: Number(victoryReceipt.silver || 0),
                keystoneSalvage: clone(victoryReceipt.keystoneSalvage || [])
            });
        }

        // The completion popup already displays XP, silver, reputation
        // and optional salvage. Do not duplicate the same quest reward
        // in a separate loot popup.
        for (const quest of newJournal.completed) {
            if (oldCompleted.has(quest.id)) continue;

            notices.push({
                type: 'complete',
                quest: clone(quest)
            });
        }

        const previouslyEarned = new Set(
            before?.crew?.achievements || []
        );
        const currentlyEarned = new Set(
            after?.crew?.achievements || []
        );

        const newAchievements = AETHERMOOR_ACHIEVEMENTS.filter(
            achievement =>
                currentlyEarned.has(achievement.id) &&
                !previouslyEarned.has(achievement.id)
        );

        if (newAchievements.length > 0) {
            notices.push({
                type: 'achievements',
                achievements: newAchievements
            });
        }

        for (const quest of newJournal.offered) {
            if (!oldOffers.has(quest.id) && !skipOffers.has(quest.id)) {
                notices.push({
                    type: 'offered',
                    questId: quest.id
                });
            }
        }

        for (const quest of newJournal.accepted) {
            const previous = oldAccepted.get(quest.id);
            if (
                previous &&
                (quest.completedGates?.length || 0) >
                    (previous.completedGates?.length || 0)
            ) {
                notices.push({
                    type: 'gate',
                    quest: clone(quest),
                    gate: clone(quest.completedGates.at(-1))
                });
            }
        }

        const oldImprintId = before?.pendingShadowImprints?.encounterId || null;
        const newImprints = after?.pendingShadowImprints;
        if (
            newImprints?.imprints?.length > 0 &&
            newImprints.encounterId !== oldImprintId
        ) {
            notices.push({
                type: 'shadow_imprints',
                encounterId: newImprints.encounterId
            });
        }

        if (!notices.length) return;
        const epoch = aethermoorContractNotificationEpoch;
        const scheduledNotices = notices.map(notice => ({
            ...notice,
            metadata
        }));

        // Ignore callbacks scheduled by a campaign that has since been reset.
        setTimeout(() => {
            if (
                epoch !== aethermoorContractNotificationEpoch ||
                getContext().chatMetadata !== metadata
            ) {
                return;
            }

            if (scheduledNotices.length > 0) {
                aethermoorContractNotifications.push(...scheduledNotices);
                void showNextAethermoorContractNotification();
            }
        }, 0);
    }

    function scheduleOfferedQuestPopups(questIds, metadata) {
        const ids = [...new Set((questIds || []).filter(Boolean))];
        if (ids.length === 0) return;

        const epoch = aethermoorContractNotificationEpoch;
        const scheduledNotices = ids.map(questId => ({
            type: 'offered',
            questId,
            metadata
        }));

        setTimeout(() => {
            if (
                epoch !== aethermoorContractNotificationEpoch ||
                getContext().chatMetadata !== metadata
            ) {
                return;
            }

            aethermoorContractNotifications.push(...scheduledNotices);
            void showNextAethermoorContractNotification();
        }, 0);
    }

    async function showNextAethermoorContractNotification() {
        if (
            aethermoorContractNotificationBusy ||
            !aethermoorContractNotifications.length
        ) {
            return;
        }

        aethermoorContractNotificationBusy = true;
        const notice = aethermoorContractNotifications.shift();
        const epoch = aethermoorContractNotificationEpoch;

        if (getContext().chatMetadata !== notice.metadata) {
            aethermoorContractNotificationBusy = false;
            void showNextAethermoorContractNotification();
            return;
        }

        try {
            if (notice.type === 'loot') {
                showAethermoorLootPopup({
                    ...notice,
                    fromQueue: true
                });
            } else if (notice.type === 'achievements') {
                showAethermoorAchievementPopup(notice.achievements);
            } else if (notice.type === 'offered') {
                await showAethermoorContractOffer(
                    notice.questId,
                    notice.metadata,
                    epoch
                );
            } else if (notice.type === 'shadow_imprints') {
                await showAethermoorShadowImprintPopup(
                    notice.metadata,
                    epoch,
                    true
                );
            } else if (
                epoch === aethermoorContractNotificationEpoch &&
                getContext().chatMetadata === notice.metadata
            ) {
                showAethermoorContractProgress(notice);
            }
        } catch (error) {
            if (epoch !== aethermoorContractNotificationEpoch) return;

            aethermoorContractNotificationBusy = false;
            reportAethermoorError(
                error,
                'Contract notification failed'
            );
            void showNextAethermoorContractNotification();
        }
    }

    function finishAethermoorContractNotification() {
        document.getElementById('aethermoor_contract_popup')?.remove();
        document.getElementById('aethermoor_shadow_imprint_popup')?.remove();
        document.getElementById('aethermoor_loot_popup')?.remove();
        aethermoorContractNotificationBusy = false;
        void showNextAethermoorContractNotification();
    }

    function questBadgeText(quest) {
        if (!quest) return 'CONTRACT';
        if (quest.isMsq === true) {
            return (quest.msq?.isClimax || quest.msq?.phase === 'finale')
                ? 'CLIMAX'
                : `CH. ${quest.msq?.chapter || 1}`;
        }
        if (quest.inTown === true) return 'IN TOWN';
        if (quest.contractType === 'site') return 'SITE DELVE';
        if (quest.contractType === 'local') return 'LOCAL';
        return quest.rank ? `RANK ${quest.rank}` : 'CONTRACT';
    }

    function formatQuestStatus(quest) {
        if (!quest) {
            return 'No active quest offer.';
        }

        const salvageDisplay = questSalvageDisplay(quest.salvage);
        const variantLabels = {
            paymaster_strongbox: 'Paymaster Strongbox',
            cipher_compartment: 'Cipher Compartment',
            scout_dead_drop: 'Scout Dead-Drop',
            rogue_automaton: 'Rogue Pre-Calamity Construct',
            breached_seal: 'Breached Sister-Vault',
            leyline_anomaly: 'Leaking Conduit Anomaly',
            lost: 'Lost Person',
            abducted: 'Abducted Person'
        };

        const typeLabel = quest.isMsq === true
            ? ((quest.msq?.isClimax || quest.msq?.phase === 'finale')
                ? 'Main Story Climax'
                : `Main Story · Chapter ${quest.msq?.chapter || 1}`)
            : quest.inTown === true
                ? 'In-Town Contract'
                : quest.contractType === 'site'
                    ? 'Site Contract (Multi-Room Delve)'
                    : quest.contractType === 'local'
                        ? 'Local Contract'
                        : quest.rank
                            ? `Rank ${quest.rank}`
                            : 'Contract';

        const lines = [
            `Quest: ${quest.title}`,
            `Status: ${quest.status}`,
            `Type: ${typeLabel}`,
            ...(variantLabels[quest.variant?.id]
                ? [`Variant: ${variantLabels[quest.variant.id]}`]
                : []),
            ...(quest.gates > 1 ? [`Gates: ${quest.gates}`] : []),
            `Payout: ${quest.payout.xp} XP, ` +
                `${quest.payout.silver} silver, ` +
                `${quest.payout.repSteps} reputation step(s)`,
            ...(salvageDisplay
                ? [`Salvage: ${salvageDisplay.label}`]
                : []),
            ''
        ];

        if (quest.status === 'offered') {
            lines.push(
                quest.isMsq === true && quest.msq?.offerNarrated === false
                    ? 'Ready to introduce — Not yet offered in chat. Accept when you want the GM to weave this hook and System card into your next reply.'
                    : 'This contract has been offered but not accepted.',
                `Objective: ${quest.currentGate?.objective || 'not established'}`
            );
        } else if (quest.status === 'in_progress') {
            lines.push(
                ...(quest.gates > 1
                    ? [`Current gate: ${quest.currentGate?.step || 1}/${quest.currentGate?.total || quest.gates}`]
                    : []),
                `Objective: ${quest.currentGate?.objective || 'not established'}`,
                ...(quest.inTown === true
                    ? ['Location: Inside the settlement (no travel required).']
                    : [])
            );
        } else if (quest.status === 'abandoned') {
            lines.push(
                `Abandoned at gate ${quest.abandonedAtGate || 'unknown'}.`,
                'No quest rewards or reputation were granted.'
            );
        } else if (quest.status === 'cancelled') {
            lines.push(
                `Cancelled at gate ${quest.cancelledAtGate || 'unknown'}.`,
                'No quest rewards or reputation were granted.'
            );
        } else if (quest.status === 'failed') {
            lines.push(
                `Failed at gate ${quest.failedAtGate || 'unknown'}.`,
                'No quest rewards or reputation were granted.'
            );
        } else if (quest.status === 'declined') {
            lines.push('This quest was declined.');
        } else if (quest.status === 'complete') {
            lines.push('This quest has been completed.');
        } else if (quest.status === 'retired_test') {
            lines.push(
                `This test quest was retired: ${
                    quest.retiredReason || 'no reason recorded'
                }.`,
                'No rewards were granted.'
            );
        }

        if (
            quest.status === 'in_progress' &&
            quest.objectiveResolution &&
            quest.structureV2?.family === 'rescue_person'
        ) {
            lines.push(
                'The person must reach the origin settlement safely. ' +
                'Confirmed arrival completes the quest automatically.'
            );
        }

        return lines.join('\n');
    }

    function openAethermoorTab(tab) {
        if (tab === 'combat') {
            void openAethermoorCombatWindow().catch(error => {
                toastr.error(error instanceof Error ? error.message : String(error), 'Aethermoor');
            });
            return;
        }

        aethermoorActiveTab = tab;

        if (aethermoorPanelOpen && aethermoorPanelElement?.hidden === false) {
            renderAethermoorTab(tab);
        } else {
            openAethermoorPanel();
        }
    }

    let aethermoorPanelElement = null;
    let aethermoorPanelOpen = false;
    let aethermoorActiveTab = 'combat';

    function addAethermoorPanelStyles() {
        if (document.getElementById('aethermoor_panel_styles')) return;
        const style = document.createElement('style');
        style.id = 'aethermoor_panel_styles';
        style.textContent = `
.aethermoor-panel { position:fixed; left:auto; top:auto; right:16px; bottom:82px; z-index:10001; width:520px; height:560px; min-width:320px; min-height:240px; max-width:calc(100vw - 24px); max-height:calc(100vh - 24px); overflow:hidden; display:flex; flex-direction:column; resize:both; color:#d0d7de; background:#12161c; border:1px solid #2b3542; border-radius:3px; box-shadow:0 12px 36px rgba(0,0,0,0.55); }
.aethermoor-panel[hidden], .aethermoor-status-strip[hidden], .aethermoor-queued-move[hidden], .aethermoor-tab-view[hidden], .aethermoor-tab-view[data-tab="combat"] .aethermoor-combat-choice-group[hidden] { display:none; }
.aethermoor-panel-header { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:9px 12px; border-bottom:1px solid #1f2730; background:#101419; cursor:move; user-select:none; touch-action:none; }
.aethermoor-panel-title { color:#4da6ff; font-family:Consolas,monospace; font-size:12px; font-weight:700; letter-spacing:1px; }
.aethermoor-status-strip { display:flex; flex-wrap:wrap; gap:4px 12px; padding:7px 12px; color:#d0d7de; background:#101419; border-bottom:1px solid #1f2730; font:11px/1.4 Consolas,monospace; }
.aethermoor-status-strip span { white-space:nowrap; }
.aethermoor-status-strip [data-stat="level"] { color:#ffffff; }
.aethermoor-status-strip [data-stat="xp"] { color:#4ade80; }
.aethermoor-status-strip [data-stat="qtik"] { color:#4ade80; }
.aethermoor-status-strip [data-stat="tansy"] { color:#c084fc; }
.aethermoor-status-strip [data-stat="silver"] { color:#ffd166; }
.aethermoor-status-copy { margin-left:auto; padding:1px 7px; color:#9caab8; background:#181d23; border:1px solid #2b3542; border-radius:2px; cursor:pointer; font:inherit; }
.aethermoor-status-copy:hover, .aethermoor-status-copy:focus-visible { color:#ffffff; border-color:#4da6ff; }
.aethermoor-queued-move { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:6px 12px; color:#ffd166; background:#181d23; border-bottom:1px solid #2b3542; border-left:3px solid #ffd166; font:11px/1.4 Consolas,monospace; }
.aethermoor-queued-move-cancel { padding:2px 7px; color:#f87171; background:#12161c; border:1px solid #f87171; border-radius:2px; cursor:pointer; font:inherit; flex-shrink:0; }
.aethermoor-queued-move-cancel:hover, .aethermoor-queued-move-cancel:focus-visible { color:#ffffff; background:#2b181c; }
.aethermoor-panel-close { min-width:28px; padding:3px 8px; color:#9caab8; background:transparent; border:1px solid #2b3542; cursor:pointer; }
.aethermoor-tabs { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:4px; padding:7px 8px; background:#101419; border-bottom:1px solid #1f2730; }
.aethermoor-tab { min-width:0; padding:6px; color:#9caab8; background:#181d23; border:1px solid #2b3542; border-radius:2px; cursor:pointer; font-size:11px; font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.aethermoor-tab.active { color:#ffffff; }
.aethermoor-tab[data-tab="combat"].active { border-top:2px solid #ef4444; }
.aethermoor-tab[data-tab="world"].active { border-top:2px solid #4da6ff; }
.aethermoor-tab[data-tab="inventory"].active { border-top:2px solid #4ade80; }
.aethermoor-tab[data-tab="shops"].active { border-top:2px solid #ffd166; }
.aethermoor-tab[data-tab="achievements"].active { border-top:2px solid #fbbf24; }
.aethermoor-tab[data-tab="aethernet"].active { border-top:2px solid #38bdf8; }
.aethermoor-tab:disabled { opacity:0.4; cursor:not-allowed; }
.aethermoor-panel-content { min-height:150px; overflow:auto; padding:12px; }
.aethermoor-contract-popup { position:fixed; z-index:10003; top:50%; left:50%; transform:translate(-50%,-50%); width:min(450px,calc(100vw - 24px)); box-sizing:border-box; padding:12px; color:#d0d7de; background:#12161c; border:1px solid #2b3542; border-left:3px solid #d99b26; border-radius:2px; box-shadow:0 12px 36px rgba(0,0,0,0.65); font:11px/1.45 'Segoe UI',Tahoma,sans-serif; }
.aethermoor-contract-popup-header { display:flex; justify-content:space-between; gap:10px; padding-bottom:5px; margin-bottom:8px; border-bottom:1px solid #1f2730; }
.aethermoor-contract-popup-heading { color:#d99b26; font-weight:700; text-transform:uppercase; letter-spacing:0.8px; }
.aethermoor-contract-popup-rank { color:#4ade80; font-weight:700; }
.aethermoor-contract-popup-title { color:#ffffff; font-weight:700; }
.aethermoor-contract-popup-rewards { margin-top:8px; }
.aethermoor-contract-popup-salvage { margin-top:6px; overflow-wrap:anywhere; }
.aethermoor-contract-popup-actions { display:flex; flex-wrap:wrap; gap:6px; margin-top:12px; }
.aethermoor-contract-popup-actions button { padding:6px 9px; color:#d0d7de; background:#181d23; border:1px solid #2b3542; cursor:pointer; font:inherit; }
.aethermoor-contract-popup-actions button:hover, .aethermoor-contract-popup-actions button:focus-visible { border-color:#d99b26; color:#ffffff; }
.aethermoor-contract-popup-actions button:disabled { opacity:0.45; cursor:not-allowed; }
#aethermoor_main_button { border-left:2px solid #4da6ff; }
.aethermoor-tab-view { display:grid; align-content:start; gap:10px; }
.aethermoor-ui-section { display:grid; gap:7px; padding:10px; background:#12161c; border:1px solid #2b3542; border-left:3px solid #4da6ff; }
.aethermoor-ui-section[data-accent="combat"] { border-left-color:#ef4444; }
.aethermoor-ui-section[data-accent="quest"] { border-left-color:#d99b26; }
.aethermoor-ui-section[data-accent="msq"] { border-left-color:#c084fc; }
.aethermoor-ui-section[data-accent="world"] { border-left-color:#4da6ff; }
.aethermoor-ui-section[data-accent="shadow"] { border-left-color:#7c3aed; background:#100c18; border-color:#2e1f47; }
.aethermoor-quest-drawer { padding:10px; background:#12161c; border:1px solid #2b3542; border-left:3px solid #d99b26; }
.aethermoor-quest-drawer[data-msq="true"] { border-left-color:#c084fc; background:#161420; }
.aethermoor-quest-drawer[data-history="true"] { border-left-color:#6e7f91; }
.aethermoor-quest-drawer > summary { cursor:pointer; color:#ffffff; font-family:Consolas,monospace; font-size:11px; font-weight:700; letter-spacing:0.6px; list-style-position:outside; }
.aethermoor-quest-drawer[data-msq="true"] > summary { color:#c084fc; }
.aethermoor-quest-drawer-body { display:grid; gap:7px; margin-top:8px; }
.aethermoor-ui-heading { color:#ffffff; font-family:Consolas,monospace; font-size:11px; font-weight:700; letter-spacing:0.6px; }
.aethermoor-ui-text { color:#9caab8; font-size:12px; line-height:1.45; white-space:pre-wrap; overflow-wrap:anywhere; }
.aethermoor-shop { position:fixed; z-index:10002; top:50%; left:50%; transform:translate(-50%,-50%); width:min(620px,calc(100vw - 24px)); height:min(75vh,720px); min-width:min(320px,calc(100vw - 24px)); min-height:min(260px,calc(100vh - 24px)); max-width:calc(100vw - 24px); max-height:calc(100vh - 24px); resize:both; overflow:auto; box-sizing:border-box; padding:12px; color:#d0d7de; background:#12161c; border:1px solid #2b3542; border-left:3px solid #4da6ff; box-shadow:0 12px 36px rgba(0,0,0,0.65); font:12px/1.5 Consolas,monospace; }
.aethermoor-shop-header { position:sticky; top:-12px; z-index:2; display:flex; justify-content:space-between; align-items:center; gap:12px; margin:-12px -12px 0; padding:12px 12px 8px; background:#12161c; border-bottom:1px solid #1f2730; cursor:move; user-select:none; touch-action:none; }
.aethermoor-shop-header-actions { display:flex; align-items:center; gap:6px; flex-shrink:0; }
.aethermoor-shop-confirm { color:#4ade80; border-color:#4ade80; }
.aethermoor-shop-title { color:#ffffff; font-weight:700; }
.aethermoor-shop-summary { margin:8px 0; color:#9caab8; white-space:pre-wrap; }
.aethermoor-vendor-row { padding:9px 0; border-top:1px solid #1f2730; }
.aethermoor-vendor-name { color:#ffffff; font-weight:700; }
.aethermoor-vendor-detail { color:#9caab8; }
.aethermoor-inventory-item { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 0; border-top:1px solid #1f2730; }
.aethermoor-inventory-item:first-child { border-top:0; }
.aethermoor-inventory-item-stacked { flex-direction:column; align-items:stretch; }
.aethermoor-inventory-item-main { min-width:0; white-space:pre-wrap; overflow-wrap:anywhere; }
.aethermoor-inventory-item-actions { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:5px; }
.aethermoor-inventory-ring-rows { display:grid; gap:5px; }
.aethermoor-inventory-ring-row { display:flex; align-items:center; justify-content:flex-end; gap:8px; }
.aethermoor-inventory-item-actions button { padding:4px 7px; color:#d0d7de; background:#181d23; border:1px solid #2b3542; cursor:pointer; font:inherit; white-space:nowrap; }
.aethermoor-inventory-item-actions button:hover, .aethermoor-inventory-item-actions button:focus-visible { border-color:#4da6ff; color:#ffffff; }
.aethermoor-rarity-uncommon, .aethermoor-inventory-gain, .aethermoor-trade-gain { color:#4ade80; }
.aethermoor-rarity-rare { color:#38bdf8; }
.aethermoor-rarity-epic { color:#c084fc; }
.aethermoor-rarity-legendary { color:#fbbf24; }
.aethermoor-inventory-loss, .aethermoor-trade-loss { color:#f87171; }
.aethermoor-inventory-neutral, .aethermoor-trade-even { color:#9caab8; }
.aethermoor-herbalist-window .aethermoor-vendor-name { color:#4ade80; }
.aethermoor-inn-window .aethermoor-vendor-name, .aethermoor-inn-window .aethermoor-inn-price { color:#ffffff; }
.aethermoor-inn-price { font-weight:700; }
.aethermoor-herbalist-window .aethermoor-vendor-row button, .aethermoor-inn-window .aethermoor-vendor-row button, #aethermoor_shop_window .aethermoor-vendor-row button:not(.aethermoor-queued-move-cancel) { min-width:28px; margin:7px 6px 0 0; padding:3px 7px; color:#d0d7de; background:#181d23; border:1px solid #2b3542; cursor:pointer; }
.aethermoor-herbalist-window .aethermoor-vendor-row button:hover, .aethermoor-inn-window .aethermoor-vendor-row button:hover, #aethermoor_shop_window .aethermoor-vendor-row button:not(.aethermoor-queued-move-cancel):hover { border-color:#4da6ff; }
.aethermoor-herbalist-window .aethermoor-vendor-row button:disabled, .aethermoor-inn-window .aethermoor-vendor-row button:disabled, #aethermoor_shop_window .aethermoor-vendor-row button:not(.aethermoor-queued-move-cancel):disabled { opacity:0.4; cursor:not-allowed; }
.aethermoor-herbalist-window .aethermoor-vendor-row span, .aethermoor-inn-window .aethermoor-vendor-row span, #aethermoor_shop_window .aethermoor-vendor-row span { display:inline-block; min-width:30px; text-align:center; color:#ffd166; }
.aethermoor-inn-window .aethermoor-vendor-row span.aethermoor-inn-price { min-width:0; text-align:left; color:#ffffff; }
.aethermoor-trade-columns { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
.aethermoor-trade-column { min-width:0; padding:10px; background:#181d23; border:1px solid #2b3542; box-shadow:inset 0 1px 8px rgba(0,0,0,0.25); }
.aethermoor-trade-column > h3 { margin:0 0 8px; color:#ffffff; font-size:12px; }
.aethermoor-smith-drawer > summary { cursor:pointer; color:#ffffff; font-size:12px; font-weight:700; list-style-position:outside; margin-left:14px; }
.aethermoor-smith-drawer[open] > summary { margin-bottom:8px; }
.aethermoor-trade-option { display:block; width:100%; margin-top:6px; padding:8px; color:#d0d7de; background:#12161c; border:1px solid #2b3542; text-align:left; white-space:pre-wrap; cursor:pointer; font:inherit; }
.aethermoor-trade-option:hover, .aethermoor-trade-option:focus-visible { border-color:#4da6ff; }
.aethermoor-trade-option[aria-pressed="true"] { border-color:#4ade80; box-shadow:0 0 0 1px #4ade80,0 0 12px rgba(74,222,128,0.16); }
.aethermoor-trade-option:disabled { opacity:0.45; cursor:not-allowed; }
.aethermoor-smith-preview { display:grid; gap:4px; margin:8px 0; padding:8px; background:#12161c; border:1px solid #2b3542; border-left:3px solid #4da6ff; border-radius:2px; font-size:11px; line-height:1.45; }
.aethermoor-smith-preview[data-keystone="true"] { background:#171323; border-color:#4c3278; border-left-color:#c084fc; }
.aethermoor-smith-keystone { display:grid; gap:3px; margin-top:4px; padding-top:5px; border-top:1px solid #35294c; font:11px/1.45 'Segoe UI',Tahoma,sans-serif; overflow-wrap:anywhere; }
.aethermoor-trade-ledger { position:sticky; bottom:-12px; margin:12px -12px -12px; padding:12px; color:#ffd166; background:#101419; border-top:1px solid #2b3542; box-shadow:0 -8px 20px rgba(0,0,0,0.45); }
.aethermoor-knowledge { padding:10px; background:#12161c; border:1px solid #2b3542; border-left:3px solid #4da6ff; }
.aethermoor-knowledge > summary, .aethermoor-knowledge-group > summary { cursor:pointer; padding:4px 0; }
.aethermoor-knowledge-group { margin-top:8px; padding-left:8px; border-left:1px solid #2b3542; }
.aethermoor-knowledge-group > summary { color:#d0d7de; font-size:12px; font-weight:700; }
.aethermoor-knowledge-group > .aethermoor-ui-section, .aethermoor-knowledge-group > .aethermoor-ui-text { margin-top:8px; }
.aethermoor-knowledge summary:focus-visible { outline:2px solid #4da6ff; outline-offset:3px; }
.aethermoor-ui-actions { display:grid; gap:6px; }
.aethermoor-ui-action { width:100%; padding:8px 10px; color:#d0d7de; background:#181d23; border:1px solid #2b3542; cursor:pointer; text-align:left; }
.aethermoor-ui-action:hover:not(:disabled), .aethermoor-ui-action:focus-visible:not(:disabled) { color:#ffffff; border-color:#4da6ff; }
.aethermoor-ui-action:disabled { opacity:0.45; cursor:not-allowed; }
.aethermoor-ui-action[data-accent="quest"]:hover, .aethermoor-ui-action[data-accent="quest"]:focus-visible { border-color:#d99b26; }
.aethermoor-ui-action[data-accent="trail-sign"] { border:1px solid #d99b26; }
.aethermoor-ui-action[data-accent="trail-sign"]:hover:not(:disabled), .aethermoor-ui-action[data-accent="trail-sign"]:focus-visible:not(:disabled) { color:#ffffff; border-color:#ffd166; }
.aethermoor-action-row { display:flex; flex-wrap:wrap; gap:6px; }
.aethermoor-action-row .aethermoor-ui-action { width:auto; flex:1 1 0; min-width:110px; padding:6px 9px; text-align:center; font-size:11px; font-weight:700; }
.aethermoor-action-row-danger .aethermoor-ui-action { padding:4px 8px; font-size:10px; font-weight:400; color:#9caab8; }
.aethermoor-action-row-danger .aethermoor-ui-action:hover:not(:disabled) { color:#f87171; border-color:#f87171; }
.aethermoor-debug-records { display:grid; gap:8px; }
.aethermoor-debug-record { display:grid; gap:6px; padding:8px; background:#181d23; border:1px solid #2b3542; border-left:3px solid #c084fc; }
.aethermoor-map-node-clickable { cursor:pointer; }
.aethermoor-map-node-clickable:hover .aethermoor-map-node-main { filter:brightness(1.35); stroke-width:2.5; }
.aethermoor-inv-drawer { padding:8px 10px; background:#12161c; border:1px solid #2b3542; border-left:3px solid #4da6ff; }
.aethermoor-inv-drawer[data-empty="true"] { border-left-color:#2b3542; }
.aethermoor-inv-drawer[data-empty="true"] > summary { color:#6e7f91; }
.aethermoor-inv-drawer[data-highlight="gold"] { border-left-color:#ffd166; }
.aethermoor-inv-drawer[data-highlight="gold"] > summary { color:#ffd166; }
.aethermoor-inv-drawer > summary { cursor:pointer; padding:2px 0; }
.aethermoor-inv-drawer-body { display:grid; gap:7px; margin-top:8px; }
.aethermoor-charsheet-stats { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:6px; margin:8px 0 10px; }
.aethermoor-charsheet-stat { padding:5px 8px; background:#181d23; border:1px solid #2b3542; border-left:3px solid #4da6ff; cursor:help; }
.aethermoor-charsheet-stat:hover { border-color:#4da6ff; background:#1d242c; }
.aethermoor-charsheet-stat-top { display:flex; align-items:baseline; justify-content:space-between; gap:6px; }
.aethermoor-charsheet-stat-label { color:#9caab8; font-size:10px; text-transform:uppercase; letter-spacing:0.5px; }
.aethermoor-charsheet-stat-value { color:#ffffff; font-size:13px; font-weight:700; white-space:nowrap; }
.aethermoor-charsheet-stat-sub { color:#6e7f91; font-size:10px; margin-top:1px; }
.aethermoor-doll-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; align-items:stretch; margin-top:8px; }
.aethermoor-doll-slot { display:flex; flex-direction:column; justify-content:space-between; min-height:68px; padding:7px 8px; background:#12161c; border:1px solid #2b3542; border-radius:2px; box-sizing:border-box; }

.aethermoor-crew-rosters {
    display:grid;
    grid-template-columns:minmax(0,1fr);
    gap:12px;
    margin-top:8px;
    min-width:0;
}

.aethermoor-gear-roster {
    min-width:0;
    padding:10px;
    background:#12161c;
    border:1px solid #2b3542;
    border-top:2px solid #4da6ff;
}

.aethermoor-gear-roster[data-owner="qtik"] {
    border-top-color:#38bdf8;
}

.aethermoor-gear-roster-header {
    display:flex;
    align-items:baseline;
    justify-content:space-between;
    gap:8px;
    padding-bottom:7px;
    margin-bottom:3px;
    border-bottom:1px solid #2b3542;
}

.aethermoor-gear-roster-title {
    color:#ffffff;
    font:700 12px/1.3 Consolas,monospace;
    letter-spacing:.6px;
}

.aethermoor-gear-roster-count {
    color:#6e7f91;
    font:10px Consolas,monospace;
}

.aethermoor-gear-row {
    display:grid;
    grid-template-columns:78px minmax(0,1fr) 130px;
    gap:10px;
    align-items:center;
    min-width:0;
    padding:6px 0;
    border-bottom:1px solid #1f2730;
}

.aethermoor-gear-row:last-child {
    border-bottom:0;
}

.aethermoor-gear-row[data-empty="true"] {
    opacity:.58;
}

.aethermoor-gear-slot {
    color:#9caab8;
    font:10px/1.35 Consolas,monospace;
    text-transform:uppercase;
    letter-spacing:.45px;
}

.aethermoor-gear-item {
    min-width:0;
}
.aethermoor-gear-name {
    min-width:0;
    white-space:normal;
    word-break:normal;
    overflow-wrap:break-word;
    color:#ffffff;
    font:600 12px/1.4 'Segoe UI',Tahoma,sans-serif;
}

.aethermoor-gear-meta {
    margin-top:2px;
    color:#6e7f91;
    font:10px/1.3 Consolas,monospace;
}

.aethermoor-gear-bonuses {
    color:#4ade80;
    font:10px/1.4 Consolas,monospace;
    text-align:right;
    overflow-wrap:anywhere;
}

.aethermoor-gear-trinket {
    margin-top:2px;
    color:#ffd166;
    font-size:10px;
    line-height:1.3;
    overflow-wrap:anywhere;
}

.aethermoor-gear-empty {
    color:#6e7f91;
    font:10px Consolas,monospace;
}

.aethermoor-charsheet-window {
    container-type:inline-size;
    container-name:aethermoor-sheet;
}

@container aethermoor-sheet (max-width:480px) {
    .aethermoor-gear-row {
        grid-template-columns:72px minmax(0,1fr);
        gap:3px 8px;
    }

    .aethermoor-gear-bonuses {
        grid-column:2;
        text-align:left;
    }

    .aethermoor-charsheet-stats {
        grid-template-columns:repeat(2,minmax(0,1fr));
    }

    .aethermoor-charsheet-bag .aethermoor-bag-grid {
        grid-template-columns:minmax(0,1fr);
    }
}

@container aethermoor-sheet (max-width:340px) {
    .aethermoor-gear-row {
        grid-template-columns:minmax(0,1fr);
    }

    .aethermoor-gear-bonuses {
        grid-column:1;
    }
}

.aethermoor-doll-slot[data-empty="true"] { background:#0e1217; border:1px dashed #2b3542; opacity:0.72; }
.aethermoor-doll-slot[data-passive="true"] { background:#141920; border:1px solid #2b3542; border-left:2px solid #38bdf8; }
.aethermoor-doll-slot.aethermoor-doll-highlight { border-color:#ffd166 !important; opacity:1; box-shadow:0 0 0 1px #ffd166, 0 0 12px rgba(255,209,102,0.28); }
.aethermoor-doll-slot-header { display:flex; justify-content:space-between; gap:4px; color:#6e7f91; font-size:10px; text-transform:uppercase; letter-spacing:0.5px; }
.aethermoor-doll-slot-name { font-size:11px; font-weight:700; line-height:1.3; margin:4px 0; overflow-wrap:anywhere; }
.aethermoor-doll-slot-bonus { color:#4ade80; font-size:10px; }
.aethermoor-doll-spacer { display:flex; align-items:center; justify-content:center; min-height:68px; opacity:0.22; pointer-events:none; }
.aethermoor-charsheet-window { display:flex; flex-direction:column; overflow:hidden; height:min(85vh,800px); }
.aethermoor-charsheet-window .aethermoor-shop-header { position:static; flex:0 0 auto; }
.aethermoor-charsheet-body {
    display:block;
    flex:1 1 auto;
    min-width:0;
    min-height:0;
    overflow-y:auto;
    overflow-x:hidden;
    scrollbar-gutter:stable;
    padding:4px 5px 12px 0;
}

.aethermoor-charsheet-top {
    display:block;
    min-width:0;
}

.aethermoor-charsheet-bag {
    display:block;
    min-width:0;
    margin-top:12px;
    padding-top:10px;
    border-top:1px solid #2b3542;
}

.aethermoor-charsheet-bag > h3 {
    margin:0 0 8px;
    color:#ffffff;
    font-size:12px;
}

.aethermoor-charsheet-bag-scroll {
    display:block;
    min-width:0;
    height:auto;
    max-height:none;
    overflow:visible;
}

.aethermoor-bag-controls[hidden] {
    display:none;
}

.aethermoor-bag-controls {
    display:flex;
    flex-wrap:wrap;
    gap:6px;
    margin-bottom:8px;
    padding:7px;
    background:#101419;
    border:1px solid #2b3542;
}

.aethermoor-bag-controls select {
    flex:1 1 130px;
    min-width:0;
}

.aethermoor-bag-card[data-keystone="true"] {
    background:#171323;
    border-color:#7c3aed;
}

.aethermoor-bag-card[data-keystone="true"] .aethermoor-bag-card-name {
    color:#e9d5ff;
}

.aethermoor-bag-card-allocation {
    color:#4ade80;
    font:10px/1.4 Consolas,monospace;
    overflow-wrap:anywhere;
}

.aethermoor-bag-card[data-keystone="true"] .aethermoor-bag-card-allocation {
    color:#ffd166;
}

.aethermoor-bag-card-kind {
    color:#ffd166;
    font:10px/1.3 Consolas,monospace;
}

.aethermoor-bag-card-status {
    color:#9caab8;
    font:10px/1.3 Consolas,monospace;
}

.aethermoor-bag-empty-filter {
    grid-column:1 / -1;
    color:#6e7f91;
    padding:10px 0;
    text-align:center;
    font:11px Consolas,monospace;
}

.aethermoor-bag-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; }
.aethermoor-bag-card { display:flex; flex-direction:column; gap:5px; min-width:0; padding:7px 8px; background:#181d23; border:1px solid #2b3542; border-radius:2px; box-sizing:border-box; }
.aethermoor-bag-card:hover { border-color:#4da6ff; }
.aethermoor-bag-card-head { display:flex; align-items:baseline; justify-content:space-between; gap:6px; color:#9caab8; font-size:10px; text-transform:uppercase; letter-spacing:0.4px; }
.aethermoor-bag-card-meta { flex-shrink:0; white-space:nowrap; color:#6e7f91; }
.aethermoor-bag-card-name {
    font:600 12px/1.4 'Segoe UI',Tahoma,sans-serif;
    white-space:normal;
    word-break:normal;
    overflow-wrap:break-word;
}

.aethermoor-bag-card-trinket {
    color:#ffd166;
    font-size:11px;
    line-height:1.4;
    white-space:normal;
    overflow-wrap:break-word;
}

.aethermoor-bag-card-foot { display:grid; gap:4px; margin-top:auto; padding-top:5px; border-top:1px solid #1f2730; }
.aethermoor-bag-card-row { display:flex; align-items:center; justify-content:space-between; gap:6px; font-size:11px; }
.aethermoor-bag-card-diff { min-width:0; overflow-wrap:anywhere; }
.aethermoor-bag-card-row button { flex-shrink:0; padding:3px 7px; color:#d0d7de; background:#12161c; border:1px solid #2b3542; border-radius:2px; cursor:pointer; font:inherit; font-size:10px; white-space:nowrap; }
.aethermoor-bag-card-row button:hover:not(:disabled), .aethermoor-bag-card-row button:focus-visible:not(:disabled) { border-color:#4da6ff; color:#ffffff; }
.aethermoor-bag-card-row button:disabled { opacity:0.4; cursor:not-allowed; }
.aethermoor-charsheet-bag-empty { color:#6e7f91; font-size:11px; padding:8px 0; }
.aethermoor-combat-window { border-left-color:#ef4444; width:min(680px,calc(100vw - 24px)); height:min(82vh,780px); }
.aethermoor-combat-window-body {
    display:grid;
    grid-template-columns:minmax(0,1fr);
    gap:8px;
    margin-top:8px;
    min-width:0;
    container: battle / inline-size;
}
.aethermoor-combat-window-body * { box-sizing:border-box; }
.am-battle-crew { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
.am-battle-vitals { min-width:0; padding:8px; background:#101419; border-left:3px solid var(--accent); }
.am-battle-line { display:flex; justify-content:space-between; gap:8px; align-items:baseline; flex-wrap:wrap; }
.am-battle-name { color:#fff; font:600 13px/1.4 'Segoe UI',sans-serif; overflow-wrap:anywhere; }
.am-battle-meta { color:#9caab8; font:11px/1.5 Consolas,monospace; overflow-wrap:anywhere; }
.am-battle-meter { height:6px; margin:5px 0; background:#303946; overflow:hidden; border-radius:2px; }
.am-battle-meter > div { height:100%; background:var(--accent); }
.am-battle-heading { color:#d0d7de; font:700 11px/1.5 Consolas,monospace; margin-top:4px; }
.am-foe-list { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr)); gap:6px; }
.am-foe { min-width:0; background:#181d23; border:1px solid #354251; border-left:3px solid #ef4444; }
.am-foe[data-selected="true"] { border-color:#4ade80; background:#172820; }
.am-foe-select { display:block; width:100%; min-width:0; text-align:left; background:transparent; color:#fff; padding:8px; border:0; cursor:pointer; font:inherit; }
.am-foe-select:hover,.am-foe-select:focus-visible { background:#26313c; }
.am-foe-select:disabled { cursor:default; opacity:1; }
.am-foe details { border-top:1px solid #2b3542; padding:4px 8px; }
.am-foe summary,.am-battle-turn > summary,.am-battle-summary > summary { cursor:pointer; color:#9caab8; font:11px/1.5 Consolas,monospace; }
.am-foe details[open] summary { color:#38bdf8; }
.am-battle-warning { color:#fbbf24; font:600 11px/1.5 Consolas,monospace; overflow-wrap:anywhere; }
.am-battle-effects { display:grid; gap:4px; padding:7px 9px; background:#211b14; border-left:3px solid #f59e0b; }
.am-battle-effects:empty { display:none; }
.am-battle-log { min-width:0; max-height:340px; overflow-y:auto; background:#101419; scrollbar-gutter:stable; }
.am-battle-turn,.am-battle-summary { padding:7px 9px; border-top:1px solid #2b3542; min-width:0; }
.am-battle-turn > summary { color:#fff; font-weight:700; overflow-wrap:anywhere; }
.am-battle-summary > summary { color:#ffd166; font-weight:700; }
.am-battle-exchange { padding:6px 0 4px; border-top:1px solid #202a35; margin-top:6px; }
.am-battle-exchange > summary { cursor:pointer; color:#9caab8; font:11px/1.5 Consolas,monospace; }
.am-battle-event {
    display:grid;
    grid-template-columns:minmax(0, 1fr) minmax(0, 1.35fr);
    align-items:baseline;
    gap:12px;
    padding:3px 0;
    font:11px/1.5 Consolas,monospace;
    overflow-wrap:anywhere;
}
.am-battle-event > span:first-child {
    min-width:0;
    color:#bdc9d7;
}
.am-battle-event > span:last-child {
    min-width:0;
    text-align:right;
    font-variant-numeric:tabular-nums;
}
.am-battle-breakdown {
    margin:7px 0;
    padding:5px 0;
    border-top:1px solid #2b3542;
}
.am-battle-breakdown-title {
    color:#93b9e7;
    font:700 10px/1.5 Consolas,monospace;
    margin-bottom:3px;
}
.am-battle-net {
    padding:6px 8px;
    margin:5px 0;
    background:#191f29;
    border-left:2px solid #38bdf8;
    color:#d0d7de;
    font:11px/1.5 Consolas,monospace;
    font-variant-numeric:tabular-nums;
}
@container battle (max-width:360px) {
    .am-battle-event {
        grid-template-columns:minmax(0,1fr);
        gap:0;
        padding:5px 0;
    }
    .am-battle-event > span:last-child {
        text-align:left;
        padding-left:8px;
    }
}
.am-battle-outcome { color:#9caab8; font:11px/1.5 Consolas,monospace; margin:4px 0; }
.am-battle-actions { display:grid; gap:4px; }
.aethermoor-combat-window-body fieldset { border:1px solid #2b3542; padding:7px; }
.aethermoor-combat-window-body legend { color:#d0d7de; font-weight:700; }
.aethermoor-combat-window-body .aethermoor-combat-choice { flex:1 1 85px; min-width:0; }
.aethermoor-combat-window-body .aethermoor-combat-actions { margin:8px 0; }
.aethermoor-combat-window-body .aethermoor-combat-actions button:first-child { border-color:#4ade80; color:#4ade80; }
.aethermoor-combat-window-body .aethermoor-combat-actions button:last-child { border-color:#8e4141; color:#fca5a5; }
@container battle (max-width:420px) {
    .am-battle-crew { grid-template-columns:minmax(0,1fr); }
    .am-foe-list { grid-template-columns:minmax(0,1fr); }
    .am-battle-event { flex-wrap:wrap; gap:2px 7px; }
}

.aethermoor-combat-surface .aethermoor-combat-choice-group[hidden] { display:none; }
.aethermoor-combat-surface .aethermoor-combat-choice-group { min-width:0; margin:8px 0; }
.aethermoor-combat-surface .aethermoor-combat-choices { display:flex; flex-direction:row; flex-wrap:wrap; align-items:stretch; gap:6px; min-width:0; }
.aethermoor-combat-surface .aethermoor-combat-choice { display:inline-flex; flex:0 0 auto; flex-direction:column; align-items:center; justify-content:center; min-width:82px; max-width:100%; min-height:40px; padding:6px 10px; color:#d0d7de; background:#181d23; border:1px solid #2b3542; border-radius:2px; cursor:pointer; font:inherit; text-align:center; line-height:1.25; }
.aethermoor-combat-surface .aethermoor-combat-choice:hover, .aethermoor-combat-surface .aethermoor-combat-choice:focus-visible { color:#ffffff; border-color:#4da6ff; background:#202b36; transform:none; animation:none; }
.aethermoor-combat-surface .aethermoor-combat-choice[aria-pressed="true"] { border-color:#4ade80; outline:2px solid #4ade80; outline-offset:1px; }
.aethermoor-combat-surface .aethermoor-combat-choice:disabled, .aethermoor-combat-surface .aethermoor-combat-choice[aria-disabled="true"] { opacity:0.35; cursor:not-allowed; transform:none; animation:none; }
.aethermoor-combat-surface .aethermoor-combat-controls { width:100%; max-width:100%; min-width:0; box-sizing:border-box; }
.aethermoor-combat-surface .aethermoor-combat-actions { display:grid; grid-template-columns:2fr 1fr; gap:6px; margin-top:6px; }
.aethermoor-combat-surface .aethermoor-combat-actions .aethermoor-ui-action { text-align:center; font-weight:700; }
.aethermoor-combat-surface .aethermoor-combat-status, .aethermoor-combat-surface .aethermoor-combat-result { width:100%; max-width:100%; min-width:0; box-sizing:border-box; white-space:pre-wrap !important; overflow-wrap:anywhere; }
.aethermoor-combat-surface .aethermoor-combat-result { min-height:140px; max-height:420px; resize:vertical; overflow-y:auto; margin:8px 0 0; padding:8px 10px; background:#101419; border:1px solid #2b3542; border-left:3px solid #ef4444; border-radius:2px; font:11px/1.45 Consolas,monospace; color:#d0d7de; }
.aethermoor-combat-surface .aethermoor-combat-forecast { margin:8px 0; padding:7px 10px; background:#101419; border:1px solid #2b3542; border-left:3px solid #ffd166; border-radius:2px; font:11px/1.45 Consolas,monospace; color:#ffd166; white-space:pre-wrap; overflow-wrap:anywhere; }
.aethermoor-combat-surface .aethermoor-combat-choice-title, .aethermoor-combat-surface .aethermoor-combat-choice-detail, .aethermoor-combat-surface .aethermoor-combat-choice-telegraph { display:block; width:100%; text-align:center; overflow-wrap:anywhere; }
.aethermoor-combat-surface .aethermoor-combat-choice-telegraph { color:#ffd166; font-size:11px; }
.aethermoor-combat-surface button, .aethermoor-combat-surface button:hover, .aethermoor-combat-surface button:focus, .aethermoor-combat-surface button:active { animation:none !important; transition:none !important; transform:none !important; }
.aethermoor-shadow-popup { position:fixed; z-index:10003; top:50%; left:50%; transform:translate(-50%,-50%); width:min(450px,calc(100vw - 24px)); box-sizing:border-box; padding:12px; color:#d0d7de; background:#100c18; border:1px solid #2e1f47; border-left:3px solid #7c3aed; border-radius:2px; box-shadow:0 12px 36px rgba(0,0,0,0.72); font:11px/1.45 'Segoe UI',Tahoma,sans-serif; }
.aethermoor-shadow-popup-header { display:flex; justify-content:space-between; align-items:baseline; gap:10px; padding-bottom:6px; margin-bottom:8px; border-bottom:1px solid #241838; }
.aethermoor-shadow-row { display:flex; align-items:flex-start; gap:8px; padding:7px 8px; margin-top:6px; background:#161024; border:1px solid #2e1f47; border-radius:2px; cursor:pointer; }
.aethermoor-shadow-row:hover { border-color:#7c3aed; }
.aethermoor-shadow-row input[type="checkbox"] { margin-top:2px; accent-color:#a855f7; cursor:pointer; }
.aethermoor-shadow-popup-actions { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:6px; margin-top:12px; padding-top:8px; border-top:1px solid #241838; }
.aethermoor-shadow-popup-actions button { padding:5px 10px; color:#d0d7de; background:#14101f; border:1px solid #2e1f47; border-radius:2px; cursor:pointer; font:inherit; font-weight:700; }
.aethermoor-shadow-popup-actions button[data-primary="true"] { background:#1c1330; border-color:#7c3aed; color:#e9d5ff; }
.aethermoor-shadow-popup-actions button:hover:not(:disabled), .aethermoor-shadow-popup-actions button:focus-visible:not(:disabled) { border-color:#a855f7; color:#ffffff; }
.aethermoor-shadow-popup-actions button:disabled { opacity:0.45; cursor:not-allowed; }
@media (max-width:600px) {.aethermoor-panel { right:8px; bottom:72px; width:calc(100vw - 16px); height:min(70vh,560px); min-width:0; resize:both; } .aethermoor-tab { padding-inline:4px; } .aethermoor-trade-columns, .aethermoor-bag-grid { grid-template-columns:1fr; } .aethermoor-charsheet-stats { grid-template-columns:repeat(2,minmax(0,1fr)); } }
`;
        document.head.appendChild(style);
    }

    function el(tag, props = null, ...children) {
        const node = document.createElement(tag);
        if (props) {
            for (const [k, v] of Object.entries(props)) {
                if (v === undefined || v === null) continue;
                if (k === 'className') node.className = v;
                else if (k === 'text') node.textContent = v;
                else if (k === 'dataset') Object.assign(node.dataset, v);
                else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
                else if (k === 'attrs') {
                    for (const [ak, av] of Object.entries(v)) {
                        if (av !== undefined && av !== null) node.setAttribute(ak, String(av));
                    }
                } else if (k.startsWith('on') && typeof v === 'function') {
                    node.addEventListener(k.slice(2).toLowerCase(), v);
                } else {
                    node[k] = v;
                }
            }
        }
        for (const child of children.flat()) {
            if (child !== null && child !== undefined && child !== false) {
                node.append(child);
            }
        }
        return node;
    }

    async function copyTextToClipboard(text, failMessage = 'Could not copy to clipboard') {
        try {
            await navigator.clipboard.writeText(text);
        } catch (_error) {
            const input = el('textarea', {
                value: text,
                style: { position: 'fixed', opacity: '0' }
            });
            document.body.appendChild(input);
            input.focus();
            input.select();
            const copied = document.execCommand('copy');
            input.remove();
            assert(copied, failMessage);
        }
    }

    let aethermoorTabViews = null;

    function ensureAethermoorTabViews() {
        if (aethermoorTabViews) return aethermoorTabViews;
        const content = aethermoorPanelElement.querySelector('.aethermoor-panel-content');
        content.replaceChildren();
        aethermoorTabViews = {};

        for (const tab of [
            'combat', 'world', 'inventory', 'shops',
            'achievements', 'aethernet'
        ]) {
            const view = el('section', {
                className: 'aethermoor-tab-view',
                dataset: { tab },
                hidden: true
            });
            content.appendChild(view);
            aethermoorTabViews[tab] = view;
        }
        return aethermoorTabViews;
    }

    function makeAethermoorSection(title, text, accent = 'world') {
        return el('section', { className: 'aethermoor-ui-section', dataset: { accent } },
            el('div', { className: 'aethermoor-ui-heading', text: title }),
            el('div', { className: 'aethermoor-ui-text', text })
        );
    }

    function makeAethermoorAction(label, accent, handler) {
        return el('button', {
            type: 'button',
            className: 'aethermoor-ui-action',
            dataset: { accent },
            text: label,
            onClick: handler
        });
    }

    const SALVAGE_BONUS_LABELS = {
        crewAtk: 'Crew ATK',
        tansyMaxHp: 'Tansy MaxHP',
        qtikMaxHp: "Q'tik MaxHP",
        frontlineDef: 'Frontline DEF',
        crewLuk: 'Crew FIN'
    };

    function formatSalvageBonuses(salvage) {
        return Object.entries(salvage?.bonus || {})
            .filter(([, value]) => Number(value) > 0)
            .map(([key, value]) => `+${value} ${SALVAGE_BONUS_LABELS[key] || key}`)
            .join(', ');
    }

    function showAethermoorAchievementPopup(achievements) {
        addAethermoorPanelStyles();

        if (!achievements?.length) {
            finishAethermoorContractNotification();
            return;
        }

        const gold = '#fbbf24';
        const heading = achievements.length === 1
            ? 'System Log // Achievement Unlocked'
            : 'System Log // Achievements Unlocked';

        const close = el('button', {
            type: 'button',
            text: 'Close',
            onClick: finishAethermoorContractNotification
        });

        const list = el('div', {
            style: {
                overflowY: 'auto',
                minHeight: '0',
                paddingRight: '5px'
            }
        });

        for (const achievement of achievements) {
            list.appendChild(el('div', {
                style: {
                    padding: '10px 2px',
                    borderBottom: '1px solid #2b3542'
                }
            },
                el('div', {
                    style: {
                        color: gold,
                        fontSize: '14px',
                        fontWeight: '700'
                    },
                    text: `★ ${achievement.title}`
                }),
                el('div', {
                    style: {
                        color: '#d0d7de',
                        marginTop: '4px',
                        fontSize: '12px'
                    },
                    text: achievement.requirement
                }),
                el('div', {
                    style: {
                        color: '#9caab8',
                        fontStyle: 'italic',
                        marginTop: '5px',
                        fontSize: '12px',
                        lineHeight: '1.5'
                    },
                    text: achievement.blurb
                }),
                el('div', {
                    style: {
                        color: '#4ade80',
                        marginTop: '7px',
                        font: '700 12px/1.4 Consolas,monospace'
                    },
                    text: formatAchievementBonus(achievement.bonus)
                })
            ));
        }

        const popup = el('section', {
            id: 'aethermoor_contract_popup',
            className: 'aethermoor-contract-popup',
            style: {
                borderLeftColor: gold,
                maxHeight: 'min(80vh, 680px)',
                display: 'flex',
                flexDirection: 'column',
                overflowWrap: 'anywhere'
            },
            attrs: {
                role: 'dialog',
                'aria-label': heading
            }
        },
            el('div', {
                className: 'aethermoor-contract-popup-header'
            },
                el('b', {
                    className: 'aethermoor-contract-popup-heading',
                    style: { color: gold },
                    text: heading
                }),
                el('b', {
                    style: { color: gold },
                    text: `×${achievements.length}`
                })
            ),
            list,
            el('div', {
                style: {
                    color: '#9caab8',
                    marginTop: '10px'
                },
                text: 'Stat bonuses, permanent privileges and one-time supplies are already applied to saved state.'
            }),
            el('div', {
                className: 'aethermoor-contract-popup-actions',
                style: { justifyContent: 'flex-end' }
            }, close)
        );

        document.body.appendChild(popup);
        close.focus();
    }

    function showAethermoorContractProgress(notice) {
        addAethermoorPanelStyles();
        const quest = notice.quest;
        const complete = notice.type === 'complete';
        const isMsq = quest.isMsq === true;

        const close = el('button', {
            type: 'button',
            text: 'Close',
            onClick: finishAethermoorContractNotification
        });

        const salvageDisplay = complete
            ? questSalvageDisplay(quest.salvage)
            : null;
        const bonusText = salvageDisplay ? formatSalvageBonuses(quest.salvage) : '';
        const popup = el('section', {
            id: 'aethermoor_contract_popup',
            className: 'aethermoor-contract-popup',
            style: isMsq ? { borderLeftColor: '#c084fc' } : null,
            attrs: {
                role: 'dialog',
                'aria-label': `${complete ? 'Contract complete' : 'Gate cleared'}: ${quest.title}`
            }
        },
            el('div', { className: 'aethermoor-contract-popup-header' },
                el('b', {
                    className: 'aethermoor-contract-popup-heading',
                    style: isMsq ? { color: '#c084fc' } : null,
                    text: complete
                        ? (isMsq ? 'System Log // Main Story Complete' : 'System Log // Contract Complete')
                        : (isMsq ? 'System Log // Main Story Gate Cleared' : 'System Log // Gate Cleared')
                }),
                el('b', {
                    className: 'aethermoor-contract-popup-rank',
                    text: complete ? questBadgeText(quest) : `GATE ${notice.gate.step}/${quest.gates}`
                })
            ),
            el('div', {
                text: complete
                    ? `Completed: ${quest.title}`
                    : `${quest.title} — ${notice.gate.objective}`
            }),
            (() => {
                const paid = complete ? (quest.completedPayout || quest.payout) : null;
                const xpBonusNote = Number(paid?.xpBonus?.bonusXp) > 0
                    ? ` (incl. +${paid.xpBonus.bonusXp} privilege)`
                    : '';
                return el('div', {
                    style: { marginTop: '6px' },
                    text: complete
                        ? `+${paid.xp} XP${xpBonusNote} | +${paid.silver} silver | +${paid.repSteps} reputation step(s)`
                        : `Next: ${quest.currentGate?.objective || 'Not recorded'}`
                });
            })(),

            salvageDisplay && el('div', {
                className: 'aethermoor-contract-popup-salvage',
                style: { color: salvageDisplay.color },
                text: `System salvage: ${salvageDisplay.label}${bonusText ? ` — ${bonusText}` : ''}`
            }),
            el('div', { className: 'aethermoor-contract-popup-actions' }, close)
        );

        document.body.appendChild(popup);
        close.focus();
    }

    function showAethermoorLootPopup({
        heading = 'System Log // Acquired Items',
        rightText = '',
        accent = '#4da6ff',
        items = [],
        loot = null,
        xp = 0,
        silver = 0,
        keystoneSalvage = [],
        fromQueue = false
    }) {

        addAethermoorPanelStyles();
        document.getElementById('aethermoor_loot_popup')?.remove();

        const rows = [];
        let hasBagItems = false;

        const addGearRow = (item, labelPrefix = null) => {
            if (!item || typeof item !== 'object') return;
            hasBagItems = true;
            const rarityKey = String(item.rarity || 'common').toLowerCase();
            const color = item.rarityColor || LOOT_RARITY_INFO[rarityKey]?.color || '#d0d7de';
            const slot = gearSlotLabel(item);
            const bonusText = formatSalvageBonuses(item);
            const pawn = Number.isInteger(item.sellValue) ? ` · Pawn ${item.sellValue}s` : '';

            rows.push(el('div', { style: { marginTop: '6px' } },
                labelPrefix ? el('span', { style: { color: '#9caab8' }, text: `${labelPrefix}: ` }) : null,
                el('b', { style: { color }, text: formatGearLabel(item) }),
                slot ? el('span', { style: { color: '#6e7f91' }, text: ` [${slot}]` }) : null,
                item.tome?.skill
                    ? el('div', {
                        style: { color: '#ffd166', marginTop: '1px' },
                        text: `${item.tome.proficiency} · ${item.tome.category} Skill Tome · Aether-Net eligible${pawn}`
                    })
                    : item.classRestricted
                        ? el('div', {
                            style: { color: '#f87171', marginTop: '1px' },
                            text: `✕ Class Restricted (Trade/Pawn Fodder)${pawn}`
                        })
                        : bonusText
                            ? el('div', { style: { color: '#4ade80', marginTop: '1px' }, text: `${bonusText}${pawn}` })
                            : pawn
                                ? el('div', { style: { color: '#9caab8', marginTop: '1px' }, text: pawn.slice(3) })
                                : null

            ));
        };

        const addCurioRow = curio => {
            if (!curio || typeof curio !== 'object') return;
            const rarityKey = String(curio.rarity || 'common').toLowerCase();
            const color = LOOT_RARITY_INFO[rarityKey]?.color || '#ffffff';
            rows.push(el('div', { style: { marginTop: '6px' } },
                el('span', { style: { color: '#9caab8' }, text: 'Curio: ' }),
                el('b', { style: { color }, text: curio.name || 'Unidentified Curio' }),
                el('span', { style: { color: '#ffd166' }, text: ` · Value ${curio.value}s` })
            ));
        };

        const addConsumableRow = entry => {
            if (!entry) return;
            const label = typeof entry === 'string'
                ? (consumableDefinition(entry)?.name || entry)
                : consumableDisplayName(entry);
            rows.push(el('div', { style: { marginTop: '6px' } },
                el('b', { style: { color: '#4ade80' }, text: `${label} ×1` })
            ));
        };

        const addMatrixRow = matrix => {
            if (!matrix || typeof matrix !== 'object') return;
            const info = LOOT_RARITY_INFO[String(matrix.rarity || '').toLowerCase()];
            rows.push(el('div', { style: { marginTop: '6px' } },
                el('span', { style: { color: '#9caab8' }, text: 'Aether Matrix: ' }),
                el('b', { style: { color: info?.color || '#d0d7de' }, text: matrixDisplayName(matrix, true) }),
                el('span', { style: { color: '#6e7f91' }, text: ' · Crafting material' })
            ));
        };

        const addSilverRow = amount => {
            const value = Number(amount || 0);
            if (!(value > 0)) return;
            rows.push(el('div', { style: { marginTop: '6px' } },
                el('b', { style: { color: '#ffd166' }, text: `+${value} Silver` }),
                el('span', { style: { color: '#6e7f91' }, text: ' · Coin stash' })
            ));
        };

        const addKindEntry = entry => {
            if (!entry || typeof entry !== 'object') return;

            switch (entry.kind) {
                case 'curio':
                    addCurioRow(entry.curio || entry);
                    return;
                case 'consumable':
                    addConsumableRow(entry.item || entry);
                    return;
                case 'silver':
                    addSilverRow(entry.silver);
                    return;
                case 'matrix':
                    addMatrixRow(entry.matrix || entry);
                    return;
                default:
                    addGearRow(entry.item || entry);
            }
        };

        const silverTotal = Number(silver || 0);
        if (Number(xp || 0) > 0 || silverTotal > 0) {
            const summaryNodes = [];
            if (Number(xp || 0) > 0) {
                summaryNodes.push(el('b', { style: { color: '#4ade80' }, text: `+${xp} XP` }));
            }
            if (Number(xp || 0) > 0 && silverTotal > 0) {
                summaryNodes.push(' | ');
            }
            if (silverTotal > 0) {
                summaryNodes.push(el('b', { style: { color: '#ffd166' }, text: `+${silverTotal} silver` }));
            }
            rows.push(el('div', { style: { marginTop: '4px' } }, ...summaryNodes));
        }

        if (Array.isArray(keystoneSalvage) && keystoneSalvage.length > 0) {
            const labels = keystoneSalvage
                .map(matrix => matrixDisplayName(matrix, true))
                .join(', ');
            rows.push(el('div', {
                style: { marginTop: '2px', color: '#9caab8', fontSize: '10px' }
            },
                el('span', { text: "★ Magpie's Fang salvaged: " }),
                el('b', { style: { color: '#ffd166' }, text: labels })
            ));
        }

        for (const entry of items || []) {
            addKindEntry(entry);
        }

        if (loot && typeof loot === 'object') {
            if (loot.matrix) addMatrixRow(loot.matrix);
            if (loot.curio) addCurioRow(loot.curio);

            if (loot.consumable || loot.potion || loot.kind === 'consumable') {
                addConsumableRow(loot.consumable || loot.potion || loot.item);
            } else if (loot.item) {
                addGearRow(loot.item, 'Merchandise');
            }

            if (loot.silver) addSilverRow(loot.silver);
            if (loot.bossHaul?.silver) addSilverRow(loot.bossHaul.silver);
        }

        if (rows.length === 0) {
            rows.push(el('div', { style: { marginTop: '6px' }, text: 'Loot saved to inventory.' }));
        }

        const closePopup = () => {
            if (fromQueue) {
                finishAethermoorContractNotification();
            } else {
                popup.remove();
            }
        };

        const close = el('button', {
            type: 'button',
            text: 'Close',
            onClick: closePopup
        });
        const openSheet = hasBagItems
            ? el('button', {
                type: 'button',
                text: 'Open Character Sheet',
                onClick: () => {
                    closePopup();
                    void openAethermoorCharacterSheetWindow().catch(error => {
                        toastr.error(error instanceof Error ? error.message : String(error), 'Aethermoor');
                    });
                }
            })
            : null;

        const popup = el('section', {
            id: 'aethermoor_loot_popup',
            className: 'aethermoor-contract-popup',
            style: { borderLeftColor: accent },
            attrs: { role: 'dialog', 'aria-label': `${heading}${rightText ? ` (${rightText})` : ''}` }
        },
            el('div', { className: 'aethermoor-contract-popup-header' },
                el('b', {
                    className: 'aethermoor-contract-popup-heading',
                    style: { color: accent },
                    text: heading
                }),
                rightText
                    ? el('span', { style: { color: '#9caab8' }, text: rightText })
                    : null
            ),
            ...rows,
            el('div', {
                style: { marginTop: '8px', color: '#9caab8' },
                text: 'Already saved to inventory and queued for your next GM reply.'
            }),
            el('div', { className: 'aethermoor-contract-popup-actions' }, openSheet, close)
        );

        document.body.appendChild(popup);
        close.focus();
    }

    async function showAethermoorContractOffer(
        questId,
        expectedMetadata = getContext().chatMetadata,
        expectedEpoch = aethermoorContractNotificationEpoch
    ) {
        if (
            getContext().chatMetadata !== expectedMetadata ||
            expectedEpoch !== aethermoorContractNotificationEpoch
        ) {
            if (expectedEpoch === aethermoorContractNotificationEpoch) {
                aethermoorContractNotificationBusy = false;
                void showNextAethermoorContractNotification();
            }
            return;
        }

        const snapshot = await readStoredCombatState();

        if (
            getContext().chatMetadata !== expectedMetadata ||
            expectedEpoch !== aethermoorContractNotificationEpoch
        ) {
            if (expectedEpoch === aethermoorContractNotificationEpoch) {
                aethermoorContractNotificationBusy = false;
                void showNextAethermoorContractNotification();
            }
            return;
        }

        const quest = ensureQuestJournal(snapshot.state).offered.find(
            entry => entry.id === questId && entry.status === 'offered'
        );

        if (!quest) {
            finishAethermoorContractNotification();
            return;
        }

        addAethermoorPanelStyles();
        document.getElementById('aethermoor_contract_popup')?.remove();

        const isMsq = quest.isMsq === true;
        const msqReadyToIntroduce = isMsq && quest.msq?.offerNarrated === false;
        const accept = el('button', {
            type: 'button',
            text: msqReadyToIntroduce ? 'Accept (Offer on Next Reply)' : 'Accept',
            onClick: () => void decide('accept')
        });
        const decline = el('button', { type: 'button', text: 'Decline', onClick: () => void decide('decline') });
        const later = el('button', {
            type: 'button',
            text: msqReadyToIntroduce ? 'Delay / Later' : 'Close / Later',
            onClick: finishAethermoorContractNotification
        });

        async function decide(action) {
            accept.disabled = true;
            decline.disabled = true;
            try {
                assert(
                    getContext().chatMetadata === expectedMetadata &&
                    expectedEpoch === aethermoorContractNotificationEpoch,
                    'Chat or campaign changed; reopen this offer in its original chat'
                );
                const output = await runStoredMechanic({
                    cases: [{ name: `contract_popup_${action}`, kind: 'quest', action, questId }]
                });
                assert(
                    output?.ok === true && output.results?.[0]?.ok !== false,
                    output?.results?.[0]?.error || `Could not ${action} the contract`
                );
                finishAethermoorContractNotification();
                toastr.info(
                    action === 'accept'
                        ? (msqReadyToIntroduce
                            ? 'Main Story chapter accepted — hook & System card queued for your next reply.'
                            : 'Contract accepted.')
                        : 'Contract declined.',
                    'Aethermoor'
                );
                if (aethermoorPanelOpen) renderAethermoorTab(aethermoorActiveTab);
            } catch (error) {
                accept.disabled = false;
                decline.disabled = false;
                toastr.error(error instanceof Error ? error.message : String(error), 'Aethermoor');
            }
        }

        const salvageDisplay = questSalvageDisplay(quest.salvage);
        const bonusText = salvageDisplay ? formatSalvageBonuses(quest.salvage) : '';
        const popup = el('section', {
            id: 'aethermoor_contract_popup',
            className: 'aethermoor-contract-popup',
            style: isMsq ? { borderLeftColor: '#c084fc' } : null,
            attrs: { role: 'dialog', 'aria-label': `Contract offered: ${quest.title}` }
        },
            el('div', { className: 'aethermoor-contract-popup-header' },
                el('span', {
                    className: 'aethermoor-contract-popup-heading',
                    style: isMsq ? { color: '#c084fc' } : null,
                    text: msqReadyToIntroduce
                        ? 'System Log // Main Story Ready'
                        : isMsq
                            ? 'System Log // Main Story Offered'
                            : 'System Log // Contract Offered'
                }),
                el('span', {
                    className: 'aethermoor-contract-popup-rank',
                    style: isMsq ? { color: '#c084fc' } : null,
                    text: questBadgeText(quest)
                })
            ),
            el('div', { className: 'aethermoor-contract-popup-title', text: quest.title }),
            msqReadyToIntroduce
                ? el('div', {
                    style: { marginTop: '6px', color: '#d8b4fe' },
                    text: 'Not yet introduced in chat. Accept when you want the GM to weave this hook into your next reply, or Delay until you’re ready (e.g. after resting).'
                })
                : null,
            el('div', { className: 'aethermoor-contract-popup-rewards' },
                el('b', { style: { color: '#4ade80' }, text: `${quest.payout.xp} XP` }),
                ' | ',
                el('b', { style: { color: '#ffd166' }, text: `${quest.payout.silver} silver` }),
                ' | ',
                el('b', { style: { color: '#38bdf8' }, text: `${quest.payout.repSteps} reputation step(s)` })
            ),
            salvageDisplay
                ? el('div', { className: 'aethermoor-contract-popup-salvage' },
                    'System salvage: ',
                    el('b', {
                        style: { color: salvageDisplay.color },
                        text: salvageDisplay.label
                    }),
                    bonusText ? ` — ${bonusText}` : ''
                )
                : null,

            el('div', {
                className: 'aethermoor-contract-popup-actions'
            }, accept, isMsq ? null : decline, later)
        );

        document.body.appendChild(popup);
        accept.focus();

    }

    async function showAethermoorShadowImprintPopup(
        expectedMetadata = getContext().chatMetadata,
        expectedEpoch = aethermoorContractNotificationEpoch,
        fromQueue = false
    ) {
        const closePopup = () => {
            if (fromQueue) {
                finishAethermoorContractNotification();
            } else {
                document.getElementById('aethermoor_shadow_imprint_popup')?.remove();
            }
        };

        if (
            getContext().chatMetadata !== expectedMetadata ||
            (fromQueue && expectedEpoch !== aethermoorContractNotificationEpoch)
        ) {
            if (fromQueue && expectedEpoch === aethermoorContractNotificationEpoch) {
                aethermoorContractNotificationBusy = false;
                void showNextAethermoorContractNotification();
            }
            return;
        }

        const snapshot = await readStoredCombatState();

        if (
            getContext().chatMetadata !== expectedMetadata ||
            (fromQueue && expectedEpoch !== aethermoorContractNotificationEpoch)
        ) {
            if (fromQueue && expectedEpoch === aethermoorContractNotificationEpoch) {
                aethermoorContractNotificationBusy = false;
                void showNextAethermoorContractNotification();
            }
            return;
        }

        const offer = snapshot.state?.pendingShadowImprints;
        const imprints = offer?.imprints || [];
        if (imprints.length === 0) {
            closePopup();
            return;
        }

        addAethermoorPanelStyles();
        document.getElementById('aethermoor_shadow_imprint_popup')?.remove();

        const selected = new Set(imprints.map(entry => entry.type));
        const bindBtn = el('button', {
            type: 'button',
            dataset: { primary: 'true' },
            text: imprints.length > 1 ? 'Bind Selected' : 'Bind'
        });
        const dismissBtn = el('button', { type: 'button', text: 'Dismiss' });
        const laterBtn = el('button', { type: 'button', text: 'Later', onClick: closePopup });

        const refreshBindButton = () => {
            bindBtn.disabled = selected.size === 0;
            bindBtn.textContent = selected.size > 1
                ? `Bind Selected (${selected.size})`
                : 'Bind';
        };

        const rows = imprints.map(entry => {
            const name = SHADOW_TYPE_LABELS[entry.type] || entry.type;
            const meta = entry.type === 'archer'
                ? `(Lv ${entry.sourceMobLevel})`
                : `(Lv ${entry.sourceMobLevel} · Tier ${entry.shadowTier})`;
            const checkbox = el('input', {
                type: 'checkbox',
                checked: true,
                onChange: () => {
                    if (checkbox.checked) selected.add(entry.type);
                    else selected.delete(entry.type);
                    refreshBindButton();
                }
            });

            return el('label', { className: 'aethermoor-shadow-row' },
                checkbox,
                el('div', { style: { minWidth: '0', flex: '1' } },
                    el('div', null,
                        el('b', { style: { color: '#e9d5ff' }, text: name }),
                        ' ',
                        el('span', { style: { color: '#9caab8' }, text: meta }),
                        ' — ',
                        entry.isNew
                            ? el('b', { style: { color: '#4ade80' }, text: 'New Imprint' })
                            : el('b', {
                                style: { color: '#ffd166' },
                                text: `Replaces Tier ${entry.previousTier} (Lv ${entry.previousLevel})`
                            })
                    ),
                    el('div', {
                        style: { color: '#9caab8', marginTop: '2px' },
                        text: shadowSummaryText(entry.type, entry.shadowTier)
                    })
                )
            );
        });

        bindBtn.addEventListener('click', async () => {
            if (selected.size === 0) return;
            bindBtn.disabled = true;
            dismissBtn.disabled = true;
            try {
                assert(
                    getContext().chatMetadata === expectedMetadata,
                    'Chat changed; reopen this imprint offer in its original chat'
                );
                const output = await runStoredMechanic({
                    cases: [{
                        name: 'bind_shadow_imprints',
                        kind: 'shadows',
                        action: 'bind_imprints',
                        expectedEncounterId: offer.encounterId,
                        shadowTypes: [...selected]

                    }]
                });
                assert(
                    output?.ok === true && output.results?.[0]?.ok !== false,
                    output?.results?.[0]?.error || 'Could not bind shadow imprints'
                );
                closePopup();
                toastr.success(
                    `Bound ${selected.size} shadow imprint${selected.size === 1 ? '' : 's'}. Queued for the GM.`,
                    'Aethermoor'
                );
                if (aethermoorPanelOpen) renderAethermoorTab(aethermoorActiveTab);
            } catch (error) {
                bindBtn.disabled = false;
                dismissBtn.disabled = false;
                toastr.error(error instanceof Error ? error.message : String(error), 'Aethermoor');
            }
        });

        dismissBtn.addEventListener('click', async () => {
            bindBtn.disabled = true;
            dismissBtn.disabled = true;
            try {
                assert(
                    getContext().chatMetadata === expectedMetadata,
                    'Chat changed; reopen this imprint offer in its original chat'
                );
                const output = await runStoredMechanic({
                    cases: [{
                        name: 'dismiss_shadow_imprints',
                        kind: 'shadows',
                        action: 'dismiss_imprints',
                        expectedEncounterId: offer.encounterId

                    }]
                });
                assert(
                    output?.ok === true && output.results?.[0]?.ok !== false,
                    output?.results?.[0]?.error || 'Could not dismiss shadow imprints'
                );
                closePopup();
                toastr.info('Shadow imprints dismissed.', 'Aethermoor');
                if (aethermoorPanelOpen) renderAethermoorTab(aethermoorActiveTab);
            } catch (error) {
                bindBtn.disabled = false;
                dismissBtn.disabled = false;
                toastr.error(error instanceof Error ? error.message : String(error), 'Aethermoor');
            }
        });

        const popup = el('section', {
            id: 'aethermoor_shadow_imprint_popup',
            className: 'aethermoor-shadow-popup',
            attrs: { role: 'dialog', 'aria-label': 'Shadow imprints detected' }
        },
            el('div', { className: 'aethermoor-shadow-popup-header' },
                el('i', { style: { color: '#d8b4fe', letterSpacing: '0.2px' }, text: 'Lingering shadow-imprints cling to the fallen.' }),
                Number.isInteger(offer.zone)
                    ? el('span', { style: { color: '#9caab8', whiteSpace: 'nowrap' }, text: `Zone ${offer.zone}` })
                    : null
            ),
            rows,
            el('div', { className: 'aethermoor-shadow-popup-actions' }, bindBtn, dismissBtn, laterBtn)
        );

        refreshBindButton();
        document.body.appendChild(popup);
        bindBtn.focus();
    }

    async function runAethermoorPanelCase(host, tab, caseData, successText) {
        try {
            const output = await runStoredMechanic({
                cases: [caseData]
            });

            assert(
                output?.ok === true &&
                output.results?.[0]?.ok !== false,
                output?.results?.[0]?.error ||
                    'Aethermoor operation failed'
            );

            if (successText) {
                toastr.info(successText, 'Aethermoor');
            }

            if (tab === 'inventory') {
                await renderInventoryTab(host);
            } else if (tab === 'aethernet') {
                await renderAetherNetTab(host);
            } else {
                await renderWorldTab(host);
            }

            return output;
        } catch (error) {
            toastr.error(
                error instanceof Error ? error.message : String(error),
                'Aethermoor'
            );
            return null;
        }
    }

    async function loadTabSnapshot(host, heading, accent = 'world') {
        try {
            return await readStoredCombatState();
        } catch (error) {
            host.replaceChildren(
                makeAethermoorSection(
                    heading,
                    !getContext().chatMetadata?.[AETHERMOOR_METADATA_KEY]
                        ? 'No campaign yet. Open World to start one.'
                        : error instanceof Error ? error.message : String(error),
                    accent
                )
            );
            return null;
        }
    }

    function appendQuestsDrawer(host, state, movementBlocked) {
        const journal = ensureQuestJournal(state);
        const accepted = journal.accepted.filter(
            quest => quest.status === 'in_progress'
        );
        const offered = journal.offered.filter(
            quest => quest.status === 'offered'
        );

        const pendingProposal = state.gmQuestProposals?.pending;
        const statusParts = [];
        if (accepted.length > 0) statusParts.push(`${accepted.length} in progress`);
        if (offered.length > 0) statusParts.push(`${offered.length} delayed`);
        if (pendingProposal) statusParts.push('1 GM proposal pending');
        const summaryLabel = statusParts.length > 0
            ? `QUESTS · ${statusParts.join(' · ')}`
            : 'QUESTS · None active';

        const hasUrgentAction =
            offered.length > 0 ||
            Boolean(pendingProposal) ||
            accepted.some(q => q.deliveryReady === true);
        const isOpen = renderWorldTab.questsOpen !== undefined
            ? Boolean(renderWorldTab.questsOpen)
            : hasUrgentAction;

        const container = el('div', { className: 'aethermoor-quest-drawer-body' });

        function makeQuestDrawer(summaryText, bodyText, { isMsq = false, isHistory = false, open = true } = {}) {
            const body = el('div', { className: 'aethermoor-quest-drawer-body' },
                bodyText ? el('div', { className: 'aethermoor-ui-text', text: bodyText }) : null
            );
            const drawer = el('details', {
                className: 'aethermoor-quest-drawer',
                open,
                dataset: {
                    ...(isMsq ? { msq: 'true' } : {}),
                    ...(isHistory ? { history: 'true' } : {})
                }
            }, el('summary', { text: summaryText }), body);
            return { drawer, body };
        }

        function addQuestAction(row, quest, label, action) {
            const button = makeAethermoorAction(
                label,
                'quest',
                async () => {
                    if (['cancel', 'fail', 'decline'].includes(action)) {
                        const isClimax = quest.isMsq === true && (
                            quest.msq?.isClimax === true ||
                            quest.msq?.phase === 'finale'
                        );

                        const consequence = isClimax
                            ? 'This permanently ends the regional storyline in failure. The regional Boss will no longer be available through this chapter.'
                            : quest.isMsq === true
                                ? 'This permanently fails the chapter and advances the regional story with negative consequences.'
                                : 'This closes the contract without granting its rewards.';

                        const confirmed = window.confirm(
                            `${label}: "${quest.title}"?\n\n` +
                            `${consequence}\n\nThis cannot be undone.`
                        );

                        if (!confirmed) return;
                    }

                    button.disabled = true;

                    try {
                        await runAethermoorPanelCase(
                            host,
                            'world',
                            {
                                name: `journal_quest_${action}`,
                                kind: 'quest',
                                action,
                                questId: quest.id
                            },
                            action === 'accept'
                                ? 'Quest accepted.'
                                : action === 'decline'
                                    ? 'Quest declined.'
                                    : action === 'fail'
                                        ? (quest.isMsq
                                            ? 'Main Story chapter failed forward. No rewards were granted.'
                                            : 'Quest marked as failed. No rewards were granted.')
                                        : 'Quest cancelled. No rewards were granted.'
                        );
                    } finally {
                        button.disabled = false;
                    }
                }
            );

            row.appendChild(button);
        }

        function renderAcceptedQuest(quest) {
            const isMsq = quest.isMsq === true;
            const gateStep = quest.currentGate?.step || 1;
            const prefix = isMsq ? 'MAIN STORY' : 'IN PROGRESS';
            const gateSuffix = quest.gates > 1 ? ` (${gateStep}/${quest.gates})` : '';
            const { drawer, body } = makeQuestDrawer(
                `${prefix} · ${quest.title}${gateSuffix}`,
                formatQuestStatus(quest),
                { isMsq, open: true }
            );

            const pendingCompletionEntry = (state.pendingQuestCompletions || []).find(
                entry => entry.questId === quest.id
            ) || null;
            const hasPendingCompletion = Boolean(pendingCompletionEntry);
            const primaryRow = el('div', { className: 'aethermoor-action-row' });

            if (quest.discoveredOnSite && !quest.objectiveResolution) {
                const here =
                    !state.currentJourney &&
                    state.currentLocationId === quest.destinationId;
                const map = state.world?.zones?.[quest.seed?.zone]?.regionMap;
                const location = regionNodeDisplayLabel(
                    state, map, quest.destinationId
                );

                body.appendChild(el('div', {
                    className: 'aethermoor-ui-text',
                    style: { color: here ? '#4ade80' : '#ffd166' },
                    text: here
                        ? quest.instanceId
                            ? state.activeInstanceId === quest.instanceId
                                ? 'Quest site: Inside the objective site.'
                                : 'Quest site entrance: Here.'
                            : 'Quest objective: Here.'
                        : `Return to the discovery site: ${location}.`
                }));
            }

            if (hasPendingCompletion) {
                const isDiscovery =
                    pendingCompletionEntry.kind === 'quest_event';

                const needsReturn =
                    quest.structureV2?.family === 'rescue_person' ||
                    (
                        quest.structureV2?.family === 'retrieve_item' &&
                        quest.requiresDelivery !== false
                    );

                const pendingProgressOnly = isDiscovery && (
                    needsReturn ||
                    quest.currentGate?.step < quest.gates
                );

                body.appendChild(el('div', {
                    className: 'aethermoor-ui-text',
                    style: { color: '#4ade80' },
                    text: pendingProgressOnly
                        ? 'Discovery pending. The retained GM reply will be confirmed before your next move or reply. No quest payout yet.'
                        : 'Completion pending. Rewards and System cards will be processed on your next reply.'
                }));

                const completeNow = makeAethermoorAction(
                    pendingProgressOnly ? 'Confirm Discovery Now' : 'Complete Now',

                    'quest',
                    async () => {
                        completeNow.disabled = true;
                        try {
                            const flushCase = pendingCompletionEntry.kind === 'quest_delivery'
                                ? {
                                    name: 'manual_flush_quest_delivery',
                                    kind: 'quest_delivery',
                                    questId: pendingCompletionEntry.questId,
                                    fromPendingFlush: true
                                }
                                : {
                                    name: 'manual_flush_quest_event',
                                    kind: 'quest_event',
                                    event: pendingCompletionEntry.event || 'found',
                                    questId: pendingCompletionEntry.questId,
                                    questItemId: pendingCompletionEntry.questItemId,
                                    fromPendingFlush: true
                                };

                            await runAethermoorPanelCase(
                                host,
                                'world',
                                flushCase,
                                pendingProgressOnly
                                    ? `Discovery confirmed: ${quest.title}.`
                                    : `Completed: ${quest.title}. System cards queued for your next reply.`
                            );

                        } finally {
                            completeNow.disabled = false;
                        }
                    }
                );
                primaryRow.appendChild(completeNow);
            }

            const linkedSite = quest.instanceId ? state.instances?.[quest.instanceId] : null;
            const atLinkedSiteEntrance = Boolean(
                linkedSite &&
                linkedSite.status !== 'exhausted' &&
                state.currentLocationId === linkedSite.entranceId &&
                !state.currentJourney &&
                !state.activeInstanceId &&
                !['active', 'spotted'].includes(state.encounter?.status)
            );

            if (atLinkedSiteEntrance) {
                primaryRow.appendChild(
                    makeAethermoorAction(
                        `Enter ${linkedSite.label}`,
                        'world',
                        () => copyAethermoorCommand(instanceCommand(linkedSite.id, 'enter'))
                    )
                );
            }

            const canRevealTerminal =
                !quest.instanceId &&
                quest.currentGate?.mode === 'combat_twist_showdown' &&
                quest.terminalThreat?.resolved !== true &&
                quest.destinationId === state.currentLocationId &&
                !state.currentJourney &&
                !state.activeInstanceId &&
                !['active', 'spotted'].includes(state.encounter?.status);

            if (canRevealTerminal) {
                primaryRow.appendChild(
                    makeAethermoorAction(
                        'Reveal Quest Threat',
                        'combat',
                        () => runAethermoorPanelCase(
                            host,
                            'world',
                            {
                                name: 'reveal_quest_terminal',
                                kind: 'quest_reveal_terminal',
                                questId: quest.id
                            },
                            'Quest threat revealed. Open Combat to resolve it.'
                        )
                    )
                );
            }

            const pendingDiscovery =
                !hasPendingCompletion &&
                !quest.objectiveResolution &&
                !state.currentJourney &&
                !state.activeInstanceId &&
                !['active', 'spotted'].includes(state.encounter?.status) &&
                quest.currentGate?.requiredDiscoveryId
                    ? quest.discoveries?.find(item =>
                        item.id === quest.currentGate.requiredDiscoveryId &&
                        item.state !== 'acquired' &&
                        (
                            item.locationId === state.currentLocationId ||
                            state.places?.[item.locationId]?.visited === true
                        )
                    )
                    : null;

            if (pendingDiscovery) {
                const awayFromSite = pendingDiscovery.locationId !== state.currentLocationId;
                const markFound = makeAethermoorAction(
                    awayFromSite
                        ? `Mark Found (Fallback) · ${pendingDiscovery.name}`
                        : `Mark Found · ${pendingDiscovery.name}`,
                    'quest',
                    async () => {
                        markFound.disabled = true;

                        try {
                            await runAethermoorPanelCase(
                                host,
                                'world',
                                {
                                    name: 'manual_quest_found',
                                    kind: 'quest_event',
                                    event: 'found',
                                    questId: quest.id,
                                    questItemId: pendingDiscovery.id,
                                    ...(awayFromSite ? { allowVisitedFallback: true } : {})
                                },
                                `Marked found: ${pendingDiscovery.name}.`
                            );
                        } finally {
                            markFound.disabled = false;
                        }
                    }
                );

                markFound.title = awayFromSite
                    ? 'Manual fallback for an already-visited quest site if completion was missed before moving.'
                    : 'Manual fallback if the GM misses the <AETHERMOOR:FOUND> tag.';
                primaryRow.appendChild(markFound);
            }

            const bringingPersonToSafety =
                Boolean(quest.objectiveResolution) &&
                quest.structureV2?.family === 'rescue_person';

            const returningWithCargo =
                Boolean(quest.objectiveResolution) &&
                quest.structureV2?.family === 'retrieve_item';

            const cargoDiscovery = returningWithCargo
                ? quest.discoveries?.find(
                    item => item.id === quest.turnIn?.discoveryId
                  ) || null
                : null;

            const cargoName = cargoDiscovery?.name || 'the quest cargo';

            if (bringingPersonToSafety) {
                body.appendChild(
                    makeAethermoorSection(
                        'BRING PERSON TO SAFETY',
                        `${quest.facts.person} must reach the origin ` +
                            'settlement. The System completes and pays this ' +
                            'quest on confirmed arrival; no NPC handover is required.',
                        isMsq ? 'msq' : 'quest'
                    )
                );
            }

            if (returningWithCargo) {
                const readyHere = Boolean(
                    quest.deliveryReady &&
                    state.currentLocationId === quest.turnIn?.locationId &&
                    !state.currentJourney &&
                    !state.activeInstanceId &&
                    !['active', 'spotted'].includes(state.encounter?.status)
                );

                body.appendChild(
                    makeAethermoorSection(
                        readyHere
                            ? 'CARGO READY TO DELIVER'
                            : 'RETURN WITH THE CARGO',
                        readyHere

                            ? `Press "Finish Quest (Deliver on Next Reply)" right ` +
                                `before sending your handover scene with ` +
                                `${quest.turnIn.recipient} so completion, ` +
                                'level-up, and achievements all land together.'
                            : `Bring ${cargoName} back to ` +
                                `${quest.turnIn.recipient}. Recovery alone ` +
                                'does not complete the quest.',
                        isMsq ? 'msq' : 'quest'
                    )
                );

                const canConfirmHandover =
                    !hasPendingCompletion &&
                    quest.deliveryReady === true &&
                    state.currentLocationId === quest.turnIn?.locationId &&
                    !state.currentJourney &&
                    !state.activeInstanceId &&
                    !['active', 'spotted'].includes(state.encounter?.status) &&
                    cargoDiscovery?.kind === 'quest_item' &&
                    cargoDiscovery.state === 'acquired';

                if (canConfirmHandover) {
                    const confirmHandover = makeAethermoorAction(
                        'Finish Quest (Deliver on Next Reply)',
                        'quest',
                        async () => {
                            confirmHandover.disabled = true;

                            try {
                                await runAethermoorPanelCase(
                                    host,
                                    'world',
                                    {
                                        name: 'manual_quest_delivery',
                                        kind: 'quest_delivery',
                                        questId: quest.id
                                    },
                                    'Quest completed! Send your handover scene to trigger the System cards.'
                                );
                            } finally {
                                confirmHandover.disabled = false;
                            }
                        }
                    );

                    confirmHandover.title =
                        'Click right before sending your handover message so completion, level-up, and achievements land in that reply (also works as a fallback if <AETHERMOOR:DELIVERED> was missed).';
                    primaryRow.appendChild(confirmHandover);
                }
            }

            const hasLiveEncounter = ['active', 'spotted'].includes(
                state.encounter?.status
            );
            const isQuestLinkedFight =
                hasLiveEncounter &&
                state.encounter?.questTerminal?.questId === quest.id;

            if (isQuestLinkedFight) {
                primaryRow.appendChild(
                    makeAethermoorAction(
                        'Fight!',
                        'combat',
                        () => openAethermoorTab('combat')
                    )
                );
            }

            if (primaryRow.childElementCount > 0) {
                body.appendChild(primaryRow);
            }

            const dangerRow = el('div', {
                className: 'aethermoor-action-row aethermoor-action-row-danger'
            });

            if (!isMsq) {
                addQuestAction(dangerRow, quest, 'Cancel Quest', 'cancel');
            }

            addQuestAction(
                dangerRow,
                quest,
                isMsq ? 'Record Story Failure' : 'Fail Quest',
                'fail'
            );

            const canManuallySolve =
                !isMsq &&
                !quest.instanceId &&
                quest.contractType !== 'site' &&
                quest.gates === 1 &&
                quest.currentGate?.trigger === 'discovery' &&
                ['retrieve_item', 'rescue_person'].includes(quest.structureV2?.family);

            if (canManuallySolve) {
                const solve = makeAethermoorAction(
                    'Solve Quest',
                    'quest',
                    async () => {
                        const confirmed = window.confirm(
                            `Manually complete "${quest.title}"?\n\n` +
                            'Use this only when the contract has already been resolved in fiction.\n\n' +
                            'This bypasses remaining discovery, delivery or escort requirements.\n\n' +
                            `Rewards: ${quest.payout.xp} XP, ` +
                            `${quest.payout.silver} silver, ` +
                            `${quest.payout.repSteps} reputation step(s).\n\n` +
                            'This cannot be undone.'
                        );
                        if (!confirmed) return;

                        solve.disabled = true;
                        try {
                            await runAethermoorPanelCase(
                                host,
                                'world',
                                {
                                    name: 'manual_solve_quest',
                                    kind: 'quest',
                                    action: 'complete',
                                    questId: quest.id,
                                    manualSolve: true
                                },
                                `Completed: ${quest.title}. Rewards applied.`
                            );
                        } finally {
                            solve.disabled = false;
                        }
                    }
                );

                solve.style.color = '#4ade80';
                solve.style.borderColor = '#35754a';
                solve.disabled = Boolean(
                    state.currentJourney ||
                    state.activeInstanceId ||
                    hasLiveEncounter ||
                    quest.seed?.zone !== state.zone
                );
                solve.title = solve.disabled
                    ? 'Available in a free scene in the quest region.'
                    : 'Manual completion override for a contract already resolved in fiction.';

                dangerRow.appendChild(solve);
            }

            body.appendChild(el('details', {
                className: 'aethermoor-knowledge-group',
                open: false
            },
                el('summary', {
                    text: 'Quest Management',
                    style: { color: '#9caab8', fontSize: '11px' }
                }),
                dangerRow
            ));

            container.appendChild(drawer);
        }
        function renderOfferedQuest(quest) {
            const isMsq = quest.isMsq === true;
            const msqReady = isMsq && quest.msq?.offerNarrated === false;
            const prefix = isMsq ? 'MAIN STORY DELAYED' : 'QUEST DELAYED';
            const { drawer, body } = makeQuestDrawer(
                `${prefix} · ${quest.title}`,
                formatQuestStatus(quest),
                { isMsq, open: true }
            );

            const row = el('div', { className: 'aethermoor-action-row' });
            addQuestAction(
                row,
                quest,
                msqReady ? 'Accept (Offer on Next Reply)' : 'Accept Quest',
                'accept'
            );
            if (!isMsq) {
                addQuestAction(row, quest, 'Decline Quest', 'decline');
            }

            body.appendChild(row);
            container.appendChild(drawer);
        }

        const msqAccepted = accepted.filter(quest => quest.isMsq === true);
        const msqOffered = offered.filter(quest => quest.isMsq === true);
        const sideAccepted = accepted.filter(quest => quest.isMsq !== true);
        const sideOffered = offered.filter(quest => quest.isMsq !== true);

        for (const quest of msqAccepted) renderAcceptedQuest(quest);
        for (const quest of msqOffered) renderOfferedQuest(quest);
        for (const quest of sideAccepted) renderAcceptedQuest(quest);
        for (const quest of sideOffered) renderOfferedQuest(quest);

        if (accepted.length === 0 && offered.length === 0) {
            container.appendChild(el('div', {
                className: 'aethermoor-ui-text',
                text: 'No active or delayed quests.'
            }));
        }

        const historyCounts = [
            ['Completed', journal.completed.length],
            ['Failed', journal.failed.length],
            ['Declined', journal.declined.length],
            ['Cancelled', journal.cancelled.length]
        ];
        const historyEntries = [
            ...[...journal.completed].reverse().map(quest =>
                `• [Done] ${quest.isMsq ? '[MSQ] ' : ''}${quest.title}`
            ),
            ...[...journal.failed].reverse().map(quest =>
                `• [Failed] ${quest.isMsq ? '[MSQ] ' : ''}${quest.title}`
            )
        ];
        const { drawer: historyDrawer } = makeQuestDrawer(
            `QUEST HISTORY · ${historyCounts.map(([l, c]) => `${l}: ${c}`).join(' · ')}`,
            historyEntries.length > 0 ? historyEntries.join('\n') : 'No completed or failed quests yet.',
            { isHistory: true, open: false }
        );
        container.appendChild(historyDrawer);

        if (pendingProposal) {
            const acceptProposal = makeAethermoorAction(
                'Accept Proposal',
                'quest',
                async () => {
                    acceptProposal.disabled = true;
                    try {
                        await runStoredMechanic({
                            cases: [{
                                name: 'accept_gm_proposal',
                                kind: 'gm_proposal',
                                action: 'accept',
                                proposalId: pendingProposal.id
                            }]
                        });
                        toastr.success(
                            `Quest accepted: ${pendingProposal.title}`,
                            'Aethermoor'
                        );
                        if (
                            aethermoorPanelOpen &&
                            aethermoorActiveTab === 'world' &&
                            aethermoorTabViews?.world
                        ) {
                            void renderWorldTab(aethermoorTabViews.world);
                        }
                    } catch (error) {
                        acceptProposal.disabled = false;
                        toastr.error(
                            error instanceof Error ? error.message : String(error),
                            'Aethermoor'
                        );
                    }
                }
            );
            const declineProposal = makeAethermoorAction('Decline', 'world', async () => {
                declineProposal.disabled = true;
                try {
                    await runStoredMechanic({
                        cases: [{
                            name: 'decline_gm_proposal',
                            kind: 'gm_proposal',
                            action: 'decline',
                            proposalId: pendingProposal.id
                        }]
                    });
                    toastr.info('Proposal declined.', 'Aethermoor');
                    if (
                        aethermoorPanelOpen &&
                        aethermoorActiveTab === 'world' &&
                        aethermoorTabViews?.world
                    ) {
                        void renderWorldTab(aethermoorTabViews.world);
                    }
                } catch (error) {
                    declineProposal.disabled = false;
                    toastr.error(
                        error instanceof Error ? error.message : String(error),
                        'Aethermoor'
                    );
                }
            });
            const suppressProposals = makeAethermoorAction(
                'No More This Zone',
                'world',
                async () => {
                    suppressProposals.disabled = true;
                    try {
                        await runStoredMechanic({
                            cases: [{
                                name: 'suppress_gm_proposals',
                                kind: 'gm_proposal',
                                action: 'suppress'
                            }]
                        });
                        toastr.warning(
                            'GM quest proposals disabled for this region.',
                            'Aethermoor'
                        );
                        if (
                            aethermoorPanelOpen &&
                            aethermoorActiveTab === 'world' &&
                            aethermoorTabViews?.world
                        ) {
                            void renderWorldTab(aethermoorTabViews.world);
                        }
                    } catch (error) {
                        suppressProposals.disabled = false;
                        toastr.error(
                            error instanceof Error ? error.message : String(error),
                            'Aethermoor'
                        );
                    }
                }
            );

            host.appendChild(el('details', {
                className: 'aethermoor-quest-drawer',
                open: true,
                dataset: { msq: 'true' }
            },
                el('summary', {
                    text: `GM PROPOSAL · ${pendingProposal.title}`
                }),
                el('div', { className: 'aethermoor-quest-drawer-body' },
                    el('div', { className: 'aethermoor-ui-text', text: pendingProposal.pitch }),
                    el('div', { className: 'aethermoor-action-row' },
                        acceptProposal,
                        declineProposal,
                        suppressProposals
                    )
                )
            ));
        }

        host.appendChild(el('details', {
            className: 'aethermoor-quest-drawer',
            open: isOpen,
            onToggle: e => { renderWorldTab.questsOpen = e.currentTarget.open; }
        },
            el('summary', { text: summaryLabel }),
            container
        ));
    }

    /*
     * Queued movement is stored in memory and scoped to the current chat's
     * metadata object. Sending the next roleplay reply consumes and clears it
     * automatically without pasting tags into the chat transcript.
     */
    let aethermoorQueuedMove = null;

    function parseQueuedMoveCommand(command, state) {
        const instanceMatch = command.match(AETHERMOOR_INSTANCE_COMMAND);
        if (instanceMatch) {
            const instanceId = instanceMatch[1];
            const action = instanceMatch[2].toLowerCase();
            const roomId = instanceMatch[3] || null;
            const instance = state?.instances?.[instanceId];
            const siteLabel = instance?.label || instanceId;
            const targetRoom = roomId ? instance?.rooms?.[roomId] : null;
            const moveLabel = !targetRoom || !targetRoom.visited
                ? 'Move into unexplored passage'
                : roomId === 'entrance'
                    ? 'Return to entrance'
                    : roomId === 'boss_chamber'
                        ? 'Enter Boss Chamber'
                        : 'Move to explored chamber';

            const label = action === 'enter'
                ? `Enter ${siteLabel}`
                : action === 'exit'
                    ? `Leave ${siteLabel}`
                    : moveLabel;

            return {
                kind: 'instance',
                instanceId,
                action,
                roomId,
                label
            };
        }

        const moveMatch = command.match(AETHERMOOR_MOVE_COMMAND);
        if (moveMatch) {
            const destinationId = moveMatch[1];

            if (destinationId.startsWith('cross:')) {
                const option = state?.world?.zones?.[state.zone]
                    ?.onwardOptions?.find(o => o.id === destinationId.slice(6));
                assert(option, 'This border road is no longer available');
                return {
                    kind: 'travel',
                    destinationId,
                    crossing: true,
                    label: `Cross ${option.direction} Border → ` +
                        (option.regionName || option.settlementName || option.flavorLabel)
                };
            }

            const regionMap = state?.world?.zones?.[state.zone]?.regionMap;
            const place = state?.places?.[destinationId];
            const settlement = Object.values(
                state?.world?.settlements || {}
            ).find(entry => entry.locationId === destinationId);
            const label = regionMap?.nodes?.[destinationId]
                ? regionNodeDisplayLabel(state, regionMap, destinationId)
                : (place?.label || settlement?.label || destinationId);

            return {
                kind: 'travel',
                destinationId,
                label: `Travel to ${label}`
            };
        }


        if (AETHERMOOR_EXPLORE_COMMAND.test(command)) {
            return {
                kind: 'travel',
                destinationId: null,
                label: 'Explore the surrounding region'
            };
        }

        return null;
    }

    let aethermoorQueuedInn = null;
    function clearAethermoorQueuedMove() {
        aethermoorQueuedMove = null;
        updateAethermoorQueuedMoveBar();
        if (aethermoorPanelOpen && aethermoorActiveTab === 'world' && aethermoorTabViews?.world) {
            void renderWorldTab(aethermoorTabViews.world);
        }
    }

    function clearAethermoorQueuedInn() {
        aethermoorQueuedInn = null;
        updateAethermoorQueuedMoveBar();
    }

    function takeQueuedMove(metadata) {
        if (aethermoorQueuedMove && aethermoorQueuedMove.metadata === metadata) {
            const taken = aethermoorQueuedMove;
            clearAethermoorQueuedMove();
            return taken;
        }
        return null;
    }

    function takeQueuedInn(metadata) {
        if (aethermoorQueuedInn && aethermoorQueuedInn.metadata === metadata) {
            const taken = aethermoorQueuedInn;
            clearAethermoorQueuedInn();
            return taken;
        }
        return null;
    }

    function queueAethermoorInnOrder(choices, label) {
        assert(
            Array.isArray(choices) && choices.length > 0,
            'Inn order is empty'
        );

        aethermoorQueuedInn = {
            metadata: getContext().chatMetadata,
            choices: clone(choices),
            label
        };

        updateAethermoorQueuedMoveBar();
        toastr.info(
            `Queued: ${label}. Send your next message to apply.`,
            'Aethermoor'
        );
    }

    function updateAethermoorQueuedMoveBar() {
        const bar = aethermoorPanelElement?.querySelector('.aethermoor-queued-move');
        if (!bar) return;

        const currentMetadata = getContext().chatMetadata;
        const activeMove = aethermoorQueuedMove?.metadata === currentMetadata ? aethermoorQueuedMove : null;
        const activeInn = aethermoorQueuedInn?.metadata === currentMetadata ? aethermoorQueuedInn : null;

        if (!activeMove && !activeInn) {
            bar.hidden = true;
            bar.replaceChildren();
            return;
        }

        const makeQueuedRow = (label, onClick) => el('div', {
            style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', width: '100%' }
        },
            el('span', { text: `Queued: ${label}` }),
            el('button', { type: 'button', className: 'aethermoor-queued-move-cancel', text: 'Cancel', onClick })
        );

        const rows = [
            activeInn && makeQueuedRow(activeInn.label, () => {
                clearAethermoorQueuedInn();
                toastr.info('Queued inn services cancelled.', 'Aethermoor');
            }),
            activeMove && makeQueuedRow(activeMove.label, () => {
                clearAethermoorQueuedMove();
                toastr.info('Queued movement cancelled.', 'Aethermoor');
            })
        ].filter(Boolean);

        Object.assign(bar.style, { flexDirection: 'column', alignItems: 'stretch' });
        bar.replaceChildren(...rows);
        bar.hidden = false;
    }

    function copyAethermoorCommand(command) {
        assert(
            typeof command === 'string' && command.length > 0,
            'Movement command is empty'
        );

        const metadata = getContext().chatMetadata;
        const state = metadata?.[AETHERMOOR_METADATA_KEY]?.state || null;
        const parsed = parseQueuedMoveCommand(command, state);

        assert(parsed, 'Unsupported movement command');

        const activeInstanceId = state?.activeInstanceId || null;
        if (activeInstanceId && parsed.kind === 'travel') {
            const activeInstance = state?.instances?.[activeInstanceId];
            const siteLabel = activeInstance?.label || activeInstanceId;
            parsed.exitInstanceId = activeInstanceId;
            parsed.exitCommand = instanceCommand(activeInstanceId, 'exit');
            parsed.label = `Leave ${siteLabel} → ${parsed.label}`;
        } else if (
            !activeInstanceId &&
            parsed.kind === 'instance' &&
            parsed.action === 'move'
        ) {
            const targetInstance = state?.instances?.[parsed.instanceId];
            const siteLabel = targetInstance?.label || parsed.instanceId;
            parsed.enterInstanceId = parsed.instanceId;
            parsed.enterCommand = instanceCommand(parsed.instanceId, 'enter');
            parsed.label = `Enter ${siteLabel} → ${parsed.label}`;
        }

        aethermoorQueuedMove = {
            metadata,
            command,
            label: parsed.label,
            parsed
        };

        updateAethermoorQueuedMoveBar();
        if (aethermoorPanelOpen && aethermoorActiveTab === 'world' && aethermoorTabViews?.world) {
            void renderWorldTab(aethermoorTabViews.world);
        }
        toastr.info(
            `Queued: ${parsed.label}. Send your next message to move.`,
            'Aethermoor'
        );
    }

    async function readFreeSettlementState(shopLabel) {
        addAethermoorPanelStyles();
        const metadata = getContext().chatMetadata;
        const snapshot = await readStoredCombatState();
        assert(getContext().chatMetadata === metadata, `Chat changed before ${shopLabel} could open`);
        const state = snapshot.state;
        const settlement = Object.values(state.world?.settlements || {}).find(
            entry => entry.locationId === state.currentLocationId && entry.zone === state.zone
        );
        assert(
            settlement && !state.currentJourney && !state.activeInstanceId &&
            !['active', 'spotted'].includes(state.encounter?.status),
            `Reach a free settlement before opening ${shopLabel}`
        );
        return { state, settlement, inventoryGuard: snapshot.inventoryGuard };
    }

    function createShopShell({ id, extraClass = '', ariaLabel, titleText, confirmText = 'Confirm', summaryText, onConfirm }) {
        document.getElementById(id)?.remove();
        const confirm = el('button', {
            type: 'button',
            className: 'aethermoor-panel-close aethermoor-shop-confirm',
            text: confirmText,
            onClick: () => onConfirm(confirm, panel)
        });
        const close = el('button', {
            type: 'button',
            className: 'aethermoor-panel-close',
            text: 'Close',
            onClick: () => panel.remove()
        });

        const header = el('div', { className: 'aethermoor-shop-header' },
            el('b', { className: 'aethermoor-shop-title', text: titleText }),
            el('div', { className: 'aethermoor-shop-header-actions' }, confirm, close)
        );
        const columns = el('div', { className: 'aethermoor-trade-columns' });
        const ledger = el('div', { className: 'aethermoor-trade-ledger' });
        const panel = el('section', {
            id,
            className: `aethermoor-shop${extraClass ? ` ${extraClass}` : ''}`,
            attrs: { role: 'dialog', 'aria-label': ariaLabel }
        }, header, el('div', { className: 'aethermoor-shop-summary', text: summaryText }), columns, ledger);
        return { panel, header, close, confirm, columns, ledger };
    }

    function formatAllocationChange(change) {
        const parts = [];

        for (const [key, label] of [
            ['atk', 'ATK'],
            ['def', 'DEF'],
            ['hp', 'MaxHP'],
            ['luk', 'FIN']
        ]) {
            const diff = Number(change?.[key] || 0);
            if (diff !== 0) {
                parts.push(`${diff > 0 ? '+' : ''}${diff} ${label}`);
            }
        }

        return parts.length > 0 ? parts.join(' · ') : 'No stat change';
    }

    function blacksmithPricingSummary(pricing) {
        const base = pricing.baseLabor ?? pricing.priceBeforeDiscount;
        const parts = [`Labor ${base}s`];

        if (pricing.finishSurcharge > 0) {
            parts.push(`finish +${pricing.finishSurcharge}s`);
        }
        if (pricing.discountSilver > 0) {
            parts.push(`discount −${pricing.discountSilver}s`);
        }
        if (pricing.creditApplied > 0) {
            parts.push(`reclamation credit −${pricing.creditApplied}s`);
        }
        if (pricing.unusedCredit > 0) {
            parts.push('excess credit forfeited');
        }

        parts.push(`Cost ${pricing.cost}s`);
        return parts.join(' · ');
    }

    /*
     * Blacksmith window.
     *
     * Previews call the pure quotation engine directly against the UI
     * snapshot, so the player sees exactly the allocation, pricing and
     * reclamation credit the engine would commit. Each work order is
     * validated with a solo quotation when added, keeping one invalid
     * line from poisoning the combined preview. The commit itself is
     * reconstructed and validated against live saved state through the
     * persistent vendor path with the inventory revision guard.
     */
    async function openAethermoorShopWindow() {
        const { state, settlement, inventoryGuard } =
            await readFreeSettlementState('the Blacksmith');

        const services = resolveVendorAction({
            action: 'services',
            state
        });

        assert(
            services?.ok === true,
            'Could not read Blacksmith services'
        );

        const commonMaterial = services.materials.find(
            material => material.suppliedBySmith === true
        );
        const physicalMaterials = services.materials.filter(
            material => material.suppliedBySmith !== true
        );

        // Draft selections. The quotation is rebuilt from these on every change.
        const basket = { work: [] };
        const selectedSales = new Map();
        const matrixQuantities = new Map();
        let keystoneSalesAllowed = false;
        let lastQuote = null;

        function currentBasket() {
            return {
                settlementId: services.settlementId,
                work: clone(basket.work),
                sell: [...selectedSales.values()].map(sale => ({
                    location: sale.location,
                    ...(sale.location === 'worn'
                        ? { owner: sale.owner, slot: sale.slot }
                        : { index: sale.index }),
                    ...(sale.equipmentId ? { equipmentId: sale.equipmentId } : {})
                })),
                sellMatrices: [...matrixQuantities.entries()]
                    .filter(([, quantity]) => quantity > 0)
                    .map(([stackKey, quantity]) => {
                        const material = physicalMaterials.find(
                            entry => entry.stackKey === stackKey
                        );
                        return {
                            rarity: material.rarity,
                            rawStat: material.rawStat,
                            quantity
                        };
                    }),
                allowKeystoneSales: keystoneSalesAllowed
            };
        }

        function hasOrderItems() {
            return basket.work.length > 0 ||
                selectedSales.size > 0 ||
                [...matrixQuantities.values()].some(q => q > 0);
        }

        function requestQuote() {
            if (!hasOrderItems()) {
                return { quote: null, error: null };
            }

            try {
                return {
                    quote: resolveVendorAction({
                        action: 'quote',
                        state,
                        basket: currentBasket()
                    }).quote,
                    error: null
                };
            } catch (error) {
                return {
                    quote: null,
                    error: error instanceof Error
                        ? error.message
                        : String(error)
                };
            }
        }

        function addWorkOrder(order) {
            try {
                resolveVendorAction({
                    action: 'quote',
                    state,
                    basket: {
                        settlementId: services.settlementId,
                        work: [order],
                        sell: [],
                        sellMatrices: [],
                        allowKeystoneSales: false
                    }
                });
            } catch (error) {
                toastr.error(
                    error instanceof Error
                        ? error.message
                        : String(error),
                    'Aethermoor'
                );
                return;
            }

            basket.work.push(order);
            refresh();
        }

        const { panel, header, close, confirm, columns, ledger } = createShopShell({
            id: 'aethermoor_shop_window',
            ariaLabel: `Blacksmith services at ${settlement.label}`,
            titleText: `System Log // Blacksmith · ${settlement.label}`,
            summaryText:
                `${services.regionName} (z${services.zone}) · Equipment reference Lv ${services.equipmentLevel}\n` +
                `Purse: ${services.purse}s · Standing: ${services.reputationTier}` +
                (services.discountPct > 0
                    ? ` (−${services.discountPct}% labor)`
                    : '') +
                '\nCommission new gear, refit owned gear, or sell equipment and Matrices. ' +
                'Sales can fund labor in the same visit.',
            onConfirm: async (confirmButton, win) => {
                if (!hasOrderItems()) {
                    toastr.warning(
                        'Add at least one work order or sale first.',
                        'Aethermoor'
                    );
                    return;
                }

                const keystoneSales = [...selectedSales.values()]
                    .filter(sale => sale.isKeystone);

                if (keystoneSales.length > 0) {
                    const confirmed = window.confirm(
                        'Sell Keystone Trinket(s)?\n\n' +
                        keystoneSales
                            .map(sale => `★ ${sale.name || 'Keystone Trinket'}`)
                            .join('\n') +
                        '\n\nAnother copy must be commissioned again with an ' +
                        'Uncommon or better Aether Matrix.\n\nSell anyway?'
                    );

                    if (!confirmed) return;
                }

                if (lastQuote && !lastQuote.canCommit) {
                    toastr.warning(
                        lastQuote.shortfall > 0
                            ? `The exchange would leave the crew ${lastQuote.shortfall}s short.`
                            : 'Required Aether Matrices are unavailable.',
                        'Aethermoor'
                    );
                    return;
                }

                confirmButton.disabled = true;

                try {
                    const committed = await runStoredMechanic({
                        cases: [{
                            name: 'commit_blacksmith_exchange',
                            kind: 'vendor',
                            action: 'commit',
                            inventoryGuard,
                            basket: currentBasket()
                        }]
                    });

                    assert(
                        committed?.ok === true &&
                            committed.results?.[0]?.ok !== false,
                        committed?.results?.[0]?.error ||
                            'Could not complete the Blacksmith exchange'
                    );

                    const receipt = committed.results[0].result?.receipt;

                    toastr.success(
                        receipt
                            ? `${receipt.bought.length} commissioned · ` +
                              `${receipt.refitted.length} refitted · ` +
                              `${receipt.sold.length + receipt.soldMatrices.length} sold · ` +
                              `Purse ${receipt.purseAfter}s`
                            : 'Blacksmith exchange complete.',
                        'Aethermoor'
                    );

                    win.remove();
                    if (aethermoorPanelOpen) {
                        renderAethermoorTab(aethermoorActiveTab);
                    }
                } catch (error) {
                    confirmButton.disabled = false;
                    toastr.error(
                        error instanceof Error
                            ? error.message
                            : String(error),
                        'Aethermoor'
                    );
                }
            }
        });

        columns.style.gridTemplateColumns = '1fr';

        // ------------------------------------------------------------
        // COMMISSION
        // ------------------------------------------------------------
        const commission = {
            owner: 'tansy',
            slot: 'weapon',
            materialKey: 'common',
            finishId: 'standard',
            delivery: 'equip',
            abilityId: null
        };

        function recipientFor(owner) {
            return services.recipients.find(
                entry => entry.owner === owner
            );
        }

        function isKeystoneSlot(owner, slot) {
            return recipientFor(owner)?.keystoneSlot === slot;
        }

        function materialForKey(key) {
            if (key === 'common') return commonMaterial;
            return physicalMaterials.find(
                material => material.stackKey === key
            ) || null;
        }

        function materialOrderFor(material) {
            return material.suppliedBySmith === true
                ? { rarity: material.rarity }
                : { rarity: material.rarity, rawStat: material.rawStat };
        }

        function materialOption(material) {
            return el('option', {
                value: material.suppliedBySmith === true
                    ? 'common'
                    : material.stackKey,
                text: material.suppliedBySmith === true
                    ? `Common (supplied here) · S${material.rawStat}`
                    : `${LOOT_RARITY_INFO[material.rarity]?.label || material.rarity} · ` +
                      `S${material.rawStat} · owned ${material.quantityOwned}`
            });
        }

        const ownerSelect = el('select', {
            className: 'text_pole',
            ariaLabel: 'Commission recipient',
            onChange: () => {
                commission.owner = ownerSelect.value;
                rebuildCommissionSlot();
            }
        }, services.recipients.map(recipient =>
            el('option', { value: recipient.owner, text: recipient.label })
        ));

        const slotSelect = el('select', {
            className: 'text_pole',
            ariaLabel: 'Commission equipment slot',
            onChange: () => {
                commission.slot = slotSelect.value;
                rebuildCommissionDependents();
            }
        });

        const materialSelect = el('select', {
            className: 'text_pole',
            ariaLabel: 'Commission material',
            onChange: () => {
                commission.materialKey = materialSelect.value;
                rebuildCommissionFinish();
            }
        });

        const commissionPreview = el('div', { className: 'aethermoor-smith-preview' });
        const refitPreview = el('div', { className: 'aethermoor-smith-preview' });

        function renderWorkPreview(host, order, fallback = null) {
            host.replaceChildren();
            delete host.dataset.keystone;

            if (!order) {
                if (fallback) {
                    host.append(...fallback());
                } else {
                    host.appendChild(el('div', {
                        className: 'aethermoor-vendor-detail',
                        text: 'Select equipment and material to preview.'
                    }));
                }
                return;
            }

            let line = null;
            let errorText = null;
            try {
                const res = resolveVendorAction({
                    action: 'quote',
                    state,
                    basket: {
                        settlementId: services.settlementId,
                        work: [order],
                        sell: [],
                        sellMatrices: [],
                        allowKeystoneSales: false
                    }
                });
                line = res.quote?.work?.[0] || null;
            } catch (error) {
                errorText = error instanceof Error ? error.message : String(error);
            }

            if (!line) {
                host.appendChild(el('div', {
                    className: 'aethermoor-vendor-detail',
                    style: { color: '#ffd166' },
                    text: errorText || 'Preview unavailable.'
                }));
                return;
            }

            if (line.isKeystone) host.dataset.keystone = 'true';

            const ownerLabel = line.owner === 'qtik' ? "Q'tik" : 'Tansy';
            host.append(
                el('div', {
                    className: 'aethermoor-vendor-name',
                    style: { color: line.rarityColor },
                    text: `${line.name} · ${line.rarity} S${line.rawStat} · ${line.finishLabel}`
                }),
                el('div', {
                    className: 'aethermoor-inventory-gain',
                    text: `${ownerLabel} · ${GEAR_SLOT_LABELS[line.slot] || line.slot} · ${gearAllocationText({ allocation: line.allocation })}`
                }),
                el('div', {
                    className: 'aethermoor-vendor-detail',
                    text: `vs current: ${formatAllocationChange(line.allocationChange)}`
                }),
                makeBlacksmithKeystoneDetails(state.crew, line, services.equipmentLevel),
                el('div', {
                    className: 'aethermoor-vendor-detail',
                    style: { color: '#ffd166', marginTop: '2px' },
                    text: blacksmithPricingSummary(line.pricing)
                })
            );
        }

        function refreshCommissionAbilityLabels() {
            if (!isKeystoneSlot(commission.owner, commission.slot)) return;
            const abilities = recipientFor(commission.owner).abilities;
            const material = materialForKey(commission.materialKey);
            const stat = material
                ? material.rawStat
                : lootStatFromRarity('uncommon', services.equipmentLevel);
            const finishes = availableEquipmentFinishes(
                state.crew,
                commission.owner,
                commission.slot,
                stat
            );
            const sampleFinish =
                finishes.find(entry => entry.id === commission.finishId) ||
                finishes[0];
            if (!sampleFinish) return;

            for (const option of abilitySelect.options) {
                const def = abilities.find(entry => entry.id === option.value);
                if (!def) continue;
                const candidate = {
                    owner: commission.owner,
                    slot: commission.slot,
                    stat,
                    rawStat: stat,
                    allocation: sampleFinish.allocation,
                    trinket: def
                };
                const projected = projectKeystoneStats(
                    state.crew,
                    commission.owner,
                    commission.slot,
                    candidate
                );
                const shortText = keystoneShortEffect(candidate, projected, state.crew.level, services.equipmentLevel);
                option.textContent = `${def.name} (${shortText}${material ? '' : ` at S${stat}`})`;
                option.title = keystoneEffectText(candidate, projected, state.crew.level, services.equipmentLevel);
            }
        }

        function refreshCommissionPreview() {
            const material = materialForKey(commission.materialKey);
            const keystone = isKeystoneSlot(commission.owner, commission.slot);

            if (material && (!keystone || commission.abilityId)) {
                renderWorkPreview(commissionPreview, {
                    service: 'commission',
                    owner: commission.owner,
                    slot: commission.slot,
                    material: materialOrderFor(material),
                    finishId: commission.finishId,
                    delivery: commission.delivery,
                    ...(keystone ? { abilityId: commission.abilityId } : {})
                });
                return;
            }

            if (keystone) {
                const sampleStat = lootStatFromRarity('uncommon', services.equipmentLevel);
                const sampleFinish = availableEquipmentFinishes(
                    state.crew,
                    commission.owner,
                    commission.slot,
                    sampleStat
                )[0];
                const abilityDef = recipientFor(commission.owner).abilities.find(
                    entry => entry.id === commission.abilityId
                );

                renderWorkPreview(commissionPreview, null, () => {
                    commissionPreview.dataset.keystone = 'true';
                    const nodes = [
                        el('div', {
                            className: 'aethermoor-vendor-detail',
                            style: { color: '#ffd166' },
                            text: 'Requires an Uncommon or better Aether Matrix (none owned).'
                        })
                    ];
                    if (sampleFinish && abilityDef) {
                        nodes.push(
                            el('div', {
                                className: 'aethermoor-vendor-detail',
                                text: `Reference preview (local Uncommon S${sampleStat} Matrix):`
                            }),
                            el('div', {
                                className: 'aethermoor-inventory-gain',
                                text: gearAllocationText({ allocation: sampleFinish.allocation })
                            }),
                            makeBlacksmithKeystoneDetails(state.crew, {
                                service: 'commission',
                                owner: commission.owner,
                                slot: commission.slot,
                                isKeystone: true,
                                trinket: abilityDef,
                                rawStat: sampleStat,
                                allocation: sampleFinish.allocation,
                                delivery: commission.delivery
                            }, services.equipmentLevel)
                        );
                    }
                    return nodes;
                });
                return;
            }

            renderWorkPreview(commissionPreview, null);
        }

        const abilitySelect = el('select', {
            className: 'text_pole',
            ariaLabel: 'Keystone ability',
            onChange: () => {
                commission.abilityId = abilitySelect.value || null;
                refreshCommissionPreview();
            }
        });

        const finishSelect = el('select', {
            className: 'text_pole',
            ariaLabel: 'Commission finish',
            onChange: () => {
                commission.finishId = finishSelect.value;
                refreshCommissionAbilityLabels();
                refreshCommissionPreview();
            }
        });

        const deliverySelect = el('select', {
            className: 'text_pole',
            ariaLabel: 'Commission delivery',
            onChange: () => {
                commission.delivery = deliverySelect.value;
                refreshCommissionPreview();
            }
        },
            el('option', {
                value: 'equip',
                text: 'Equip immediately (displaced gear returns to bag)'
            }),
            el('option', {
                value: 'bag',
                text: 'Deliver to bag reserves'
            })
        );

        function rebuildCommissionSlot() {
            const recipient = recipientFor(commission.owner);

            slotSelect.replaceChildren(...recipient.slots.map(slot =>
                el('option', {
                    value: slot,
                    text: GEAR_SLOT_LABELS[slot] || slot
                })
            ));
            commission.slot = recipient.slots[0];
            rebuildCommissionDependents();
        }

        function rebuildCommissionDependents() {
            const keystone = isKeystoneSlot(
                commission.owner,
                commission.slot
            );

            abilitySelect.hidden = !keystone;
            if (keystone) {
                const abilities = recipientFor(commission.owner).abilities;
                abilitySelect.replaceChildren(...abilities.map(def =>
                    el('option', {
                        value: def.id,
                        text: def.name
                    })
                ));
                if (!abilities.some(def => def.id === commission.abilityId)) {
                    commission.abilityId = abilities[0]?.id || null;
                }
                if (commission.abilityId) {
                    abilitySelect.value = commission.abilityId;
                }
            } else {
                commission.abilityId = null;
            }

            const options = [];
            if (!keystone) {
                options.push(materialOption(commonMaterial));
            }
            for (const material of physicalMaterials) {
                if (keystone && material.supportsKeystone !== true) continue;
                options.push(materialOption(material));
            }
            if (options.length === 0) {
                options.push(el('option', {
                    value: '',
                    text: 'No Uncommon or better Matrix owned',
                    disabled: true
                }));
            }
            materialSelect.replaceChildren(...options);

            const usableMaterials = [...materialSelect.options].filter(
                option => !option.disabled
            );
            if (!usableMaterials.some(
                option => option.value === commission.materialKey
            )) {
                commission.materialKey = usableMaterials[0]?.value || null;
            }
            if (commission.materialKey) {
                materialSelect.value = commission.materialKey;
            }

            rebuildCommissionFinish();
        }

        function rebuildCommissionFinish() {
            const material = materialForKey(commission.materialKey);
            let finishes = [];

            if (material) {
                try {
                    finishes = availableEquipmentFinishes(
                        state.crew,
                        commission.owner,
                        commission.slot,
                        material.rawStat
                    );
                } catch (_error) {
                    finishes = [];
                }
            }

            finishSelect.replaceChildren(...finishes.map(finish =>
                el('option', {
                    value: finish.id,
                    text: `${finish.label} · ×${finish.pricePct}% labor · ` +
                        `${gearAllocationText({ allocation: finish.allocation })}`
                })
            ));

            if (![...finishSelect.options].some(
                option => option.value === commission.finishId
            )) {
                commission.finishId = finishes[0]?.id || 'standard';
            }
            if (finishes.length > 0) {
                finishSelect.value = commission.finishId;
            }

            refreshCommissionAbilityLabels();
            refreshCommissionPreview();
        }

        const commissionSection = el('section', { className: 'aethermoor-trade-column' },
            el('h3', { text: 'COMMISSION NEW EQUIPMENT' }),
            el('div', { className: 'aethermoor-vendor-detail', text: 'Adventuring supplies the material; the Blacksmith supplies the expertise. Silver pays for the labor.' }),
            ownerSelect,
            slotSelect,
            materialSelect,
            abilitySelect,
            finishSelect,
            deliverySelect,
            commissionPreview,
            makeAethermoorAction('Add Commission to Order', 'quest', () => {
                const material = materialForKey(commission.materialKey);

                if (!material) {
                    toastr.warning(
                        'No eligible material is selected. Find an Uncommon or better Aether Matrix first.',
                        'Aethermoor'
                    );
                    return;
                }

                const keystone = isKeystoneSlot(
                    commission.owner,
                    commission.slot
                );

                const order = {
                    service: 'commission',
                    owner: commission.owner,
                    slot: commission.slot,
                    material: materialOrderFor(material),
                    finishId: commission.finishId,
                    delivery: commission.delivery
                };

                if (keystone) {
                    if (!commission.abilityId) {
                        toastr.warning('Select a Keystone ability.', 'Aethermoor');
                        return;
                    }
                    order.abilityId = commission.abilityId;
                }

                addWorkOrder(order);
            })
        );
        columns.appendChild(commissionSection);

        // ------------------------------------------------------------
        // REFIT
        // ------------------------------------------------------------
        const refit = { equipmentId: null, materialKey: null, finishId: 'standard' };

        function refitEntry() {
            return services.equipment.find(
                entry => entry.equipmentId === refit.equipmentId
            ) || null;
        }

        function refitItemStat(entry) {
            return Number(entry?.item?.stat ?? entry?.item?.rawStat ?? 0);
        }

        function refreshRefitPreview() {
            const entry = refitEntry();
            const material = materialForKey(refit.materialKey);

            if (!entry || !material) {
                renderWorkPreview(refitPreview, null, () => [
                    el('div', {
                        className: 'aethermoor-vendor-detail',
                        text: entry
                            ? 'No eligible Aether Matrix owned to refit this item.'
                            : 'No refittable equipment owned.'
                    })
                ]);
                return;
            }

            renderWorkPreview(refitPreview, {
                service: 'refit',
                equipmentId: entry.equipmentId,
                material: materialOrderFor(material),
                finishId: refit.finishId
            });
        }

        const refitSelect = el('select', {
            className: 'text_pole',
            ariaLabel: 'Equipment to refit',
            onChange: () => {
                refit.equipmentId = refitSelect.value || null;
                rebuildRefitMaterial();
            }
        });

        const refitMaterialSelect = el('select', {
            className: 'text_pole',
            ariaLabel: 'Refit material',
            onChange: () => {
                refit.materialKey = refitMaterialSelect.value || null;
                rebuildRefitFinish();
            }
        });

        const refitFinishSelect = el('select', {
            className: 'text_pole',
            ariaLabel: 'Refit finish',
            onChange: () => {
                refit.finishId = refitFinishSelect.value;
                refreshRefitPreview();
            }
        });

        function rebuildRefitEquipment() {
            const refittable = services.equipment.filter(
                entry => entry.refittable === true
            );

            refitSelect.replaceChildren(...(refittable.length > 0
                ? refittable.map(entry =>
                    el('option', {
                        value: entry.equipmentId,
                        text: `${entry.location === 'worn' ? 'Worn' : 'Bag'} · ` +
                            `${entry.item.name || 'Unnamed gear'} · ` +
                            `S${refitItemStat(entry)}` +
                            (entry.isKeystone ? ' ★ Keystone' : '')
                    })
                )
                : [el('option', {
                    value: '',
                    text: 'No refittable equipment',
                    disabled: true
                })]));

            refit.equipmentId = refitSelect.value || null;
            rebuildRefitMaterial();
        }

        function rebuildRefitMaterial() {
            const entry = refitEntry();
            const keystone = entry?.isKeystone === true;
            const options = [];

            if (entry) {
                if (!keystone) {
                    options.push(materialOption(commonMaterial));
                }
                for (const material of physicalMaterials) {
                    if (keystone && material.supportsKeystone !== true) continue;
                    options.push(materialOption(material));
                }
            }
            if (options.length === 0) {
                options.push(el('option', {
                    value: '',
                    text: entry ? 'No eligible material' : 'No refittable equipment',
                    disabled: true
                }));
            }

            refitMaterialSelect.replaceChildren(...options);
            refitMaterialSelect.disabled = !entry || [...refitMaterialSelect.options].every(opt => opt.disabled);
            refit.materialKey = refitMaterialSelect.disabled ? null : (refitMaterialSelect.value || null);
            rebuildRefitFinish();
        }

        function rebuildRefitFinish() {
            const entry = refitEntry();
            const material = materialForKey(refit.materialKey);
            let finishes = [];

            if (entry && material) {
                try {
                    finishes = availableEquipmentFinishes(
                        state.crew,
                        entry.owner,
                        entry.slot,
                        material.rawStat
                    );
                } catch (_error) {
                    finishes = [];
                }
            }

            refitFinishSelect.replaceChildren(...(finishes.length > 0
                ? finishes.map(finish =>
                    el('option', {
                        value: finish.id,
                        text: `${finish.label} · ×${finish.pricePct}% labor · ` +
                            `${gearAllocationText({ allocation: finish.allocation })}`
                    })
                )
                : [el('option', { value: '', text: '—', disabled: true })]));
            refitFinishSelect.disabled = finishes.length === 0;
            if (![...refitFinishSelect.options].some(
                option => !option.disabled && option.value === refit.finishId
            )) {
                refit.finishId = finishes[0]?.id || 'standard';
            }
            if (finishes.length > 0) {
                refitFinishSelect.value = refit.finishId;
            }

            refreshRefitPreview();
        }

        const refittableCount = services.equipment.filter(
            entry => entry.refittable === true
        ).length;
        const refitSummary = el('summary', {
            text: `REFIT OWNED EQUIPMENT · ${refittableCount > 0 ? `${refittableCount} available` : 'None owned'}`
        });
        const refitSection = el('details', {
            className: 'aethermoor-trade-column aethermoor-smith-drawer',
            open: false
        },
            refitSummary,
            el('div', { className: 'aethermoor-vendor-detail', text: 'Refitting replaces the item\'s matrix while preserving its name, identity and Keystone ability. The previous matrix is destroyed. The old gear\'s reclamation value is credited against the labor; excess credit is forfeited.' }),
            refitSelect,
            refitMaterialSelect,
            refitFinishSelect,
            refitPreview,
            makeAethermoorAction('Add Refit to Order', 'quest', () => {
                const entry = refitEntry();
                const material = materialForKey(refit.materialKey);

                if (!entry || !material) {
                    toastr.warning(
                        'Select owned equipment and an eligible material.',
                        'Aethermoor'
                    );
                    return;
                }

                addWorkOrder({
                    service: 'refit',
                    equipmentId: entry.equipmentId,
                    material: materialOrderFor(material),
                    finishId: refit.finishId
                });
            })
        );
        columns.appendChild(refitSection);

        // ------------------------------------------------------------
        // SELL EQUIPMENT
        // ------------------------------------------------------------
        const saleButtons = [];

        const keystoneCheckbox = el('input', {
            type: 'checkbox',
            checked: false,
            onChange: () => {
                keystoneSalesAllowed = keystoneCheckbox.checked;
                if (!keystoneSalesAllowed) {
                    for (const [key, sale] of selectedSales) {
                        if (sale.isKeystone) selectedSales.delete(key);
                    }
                }
                refresh();
            }
        });

        const totalSellableItems =
            services.equipment.length +
            services.merchandise.length +
            physicalMaterials.length;
        const sellSummary = el('summary', {
            text: `SELL GEAR & MATRICES · ${totalSellableItems} available`
        });
        const sellSection = el('details', {
            className: 'aethermoor-trade-column aethermoor-smith-drawer',
            open: false
        },
            sellSummary,
            el('label', {
                style: {
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    marginBottom: '8px',
                    padding: '6px',
                    color: '#ffd166',
                    background: '#181d23',
                    border: '1px solid #2b3542',
                    cursor: 'pointer',
                    fontWeight: '700'
                }
            },
                keystoneCheckbox,
                el('span', { text: 'Allow Keystone Trinket sales' })
            ),
            el('div', { className: 'aethermoor-vendor-detail', text: 'Used gear is sold for reclamation. Off-class gear and Skill Tomes usually earn more on the Aether-Net.' })
        );
        columns.appendChild(sellSection);

        function saleKeyForEntry(entry) {
            return entry.location === 'worn'
                ? `worn:${entry.owner}:${entry.slot}`
                : `bag:${entry.index}`;
        }

        function addSaleRow(entry) {
            const key = saleKeyForEntry(entry);
            const isKeystone = entry.isKeystone === true;
            const rarity = String(entry.item.rarity || 'common').toLowerCase();
            const slotLabel = entry.location === 'worn'
                ? `Worn · ${gearSlotLabel(entry.item, entry.slot)}`
                : 'Bag';
            const stat = refitItemStat(entry);

            let tooltip = '';
            if (isKeystone && entry.item?.trinket?.id) {
                const effStats = entry.location === 'worn'
                    ? derived(state.crew)
                    : projectKeystoneStats(state.crew, entry.owner, entry.slot, entry.item);
                tooltip = `★ ${entry.item.trinket.name}: ${keystoneEffectText(entry.item, effStats, state.crew.level, services.equipmentLevel)}`;
            }

            const button = el('button', {
                type: 'button',
                className: 'aethermoor-trade-option',
                onClick: () => {
                    if (isKeystone && !keystoneSalesAllowed) {
                        toastr.warning(
                            'Enable Keystone sales above to select this trinket.',
                            'Aethermoor'
                        );
                        return;
                    }

                    if (selectedSales.has(key)) {
                        selectedSales.delete(key);
                    } else {
                        selectedSales.set(key, {
                            key,
                            location: entry.location,
                            ...(entry.location === 'worn'
                                ? { owner: entry.owner, slot: entry.slot }
                                : { index: entry.index }),
                            ...(entry.equipmentId
                                ? { equipmentId: entry.equipmentId }
                                : {}),
                            name: entry.item.name || 'Unnamed gear',
                            isKeystone
                        });
                    }

                    refresh();
                }
            },
                el('div', {
                    className: `aethermoor-vendor-name aethermoor-rarity-${rarity}`,
                    style: isKeystone ? { color: '#e9d5ff' } : null,
                    text: `${isKeystone ? '★ ' : ''}${entry.item.name || 'Unnamed gear'} · +${entry.resaleValue}s`
                }),
                el('div', {
                    className: 'aethermoor-vendor-detail',
                    text: [
                        slotLabel,
                        stat > 0 ? `S${stat}` : null,
                        isKeystone && entry.item.trinket?.name ? `★ ${entry.item.trinket.name}` : null,
                        isKeystone ? 'Protected' : null
                    ].filter(Boolean).join(' · ')
                })
            );

            sellSection.appendChild(button);
            saleButtons.push({ button, key, isKeystone, tooltip });
        }

        for (const entry of services.equipment) addSaleRow(entry);
        for (const entry of services.merchandise) addSaleRow(entry);

        const matrixControls = [];

        if (physicalMaterials.length > 0) {
            sellSection.appendChild(el('div', {
                className: 'aethermoor-ui-heading',
                style: { marginTop: '10px' },
                text: 'AETHER MATRICES'
            }));
        }

        for (const material of physicalMaterials) {
            const key = material.stackKey;
            const rarityColor =
                LOOT_RARITY_INFO[material.rarity]?.color || '#d0d7de';
            const count = el('span');
            const minus = el('button', {
                type: 'button',
                text: '−',
                onClick: () => {
                    const next = (matrixQuantities.get(key) || 0) - 1;
                    if (next > 0) matrixQuantities.set(key, next);
                    else matrixQuantities.delete(key);
                    refresh();
                }
            });
            const plus = el('button', {
                type: 'button',
                text: '+',
                onClick: () => {
                    matrixQuantities.set(
                        key,
                        (matrixQuantities.get(key) || 0) + 1
                    );
                    refresh();
                }
            });

            sellSection.appendChild(el('div', { className: 'aethermoor-vendor-row' },
                el('div', {
                    className: 'aethermoor-vendor-name',
                    style: { color: rarityColor },
                    text: matrixDisplayName(
                        {
                            rarity: material.rarity,
                            rawStat: material.rawStat,
                            quantity: material.quantityOwned
                        },
                        true
                    )
                }),

                el('div', {
                    className: 'aethermoor-vendor-detail',
                    text: 'Sale value appears in the quotation below.'
                }),
                minus,
                count,
                plus
            ));

            matrixControls.push({ key, minus, plus, count, max: material.quantityOwned });
        }

        // ------------------------------------------------------------
        // CURRENT ORDER
        // ------------------------------------------------------------
        const orderHost = el('div', {});
        columns.appendChild(el('section', { className: 'aethermoor-trade-column' },
            el('h3', { text: 'CURRENT ORDER' }),
            orderHost
        ));

        function removeButton(label, onRemove) {
            return el('button', {
                type: 'button',
                className: 'aethermoor-queued-move-cancel',
                text: label,
                onClick: onRemove
            });
        }

        function renderOrder(quote, error) {
            orderHost.replaceChildren();

            if (error) {
                orderHost.appendChild(el('div', {
                    className: 'aethermoor-vendor-detail',
                    style: { color: '#f87171' },
                    text: `Quotation failed: ${error}`
                }));
            }

            if (!hasOrderItems() && !error) {
                orderHost.appendChild(el('div', {
                    className: 'aethermoor-vendor-detail',
                    text: 'Nothing ordered yet. Add a commission or refit, or select gear and Matrices to sell.'
                }));
                return;
            }

            basket.work.forEach((order, index) => {
                const line = quote?.work?.[index] || null;
                const fallbackEntry = order.equipmentId
                    ? services.equipment.find(
                        entry => entry.equipmentId === order.equipmentId
                    )
                    : null;
                const owner = line?.owner ?? order.owner ?? fallbackEntry?.owner;
                const ownerLabel = owner === 'qtik' ? "Q'tik" : 'Tansy';
                const fallbackLabel = fallbackEntry?.item?.name ||
                    GEAR_SLOT_LABELS[order.slot ?? fallbackEntry?.slot] ||
                    order.slot ||
                    'Equipment';

                orderHost.appendChild(el('div', { className: 'aethermoor-vendor-row' },
                    el('div', {
                        className: 'aethermoor-vendor-name',
                        style: line ? { color: line.rarityColor } : null,
                        text: line
                            ? `${line.service === 'refit' ? 'Refit' : 'Commission'} · ${line.name}`
                            : `${order.service === 'refit' ? 'Refit' : 'Commission'} · ${ownerLabel} · ${fallbackLabel}`
                    }),

                    line
                        ? el('div', {
                            className: 'aethermoor-vendor-detail',
                            text: `${ownerLabel} · ${GEAR_SLOT_LABELS[line.slot] || line.slot} · ` +
                                `${line.rarity} S${line.rawStat} · ${line.finishLabel}` +
                                (line.isKeystone ? ` · ★ ${line.trinket.name}` : '') +
                                (line.service === 'commission'
                                    ? line.delivery === 'equip' ? ' · Equip now' : ' · To bag'
                                    : '')
                        })
                        : null,
                    line
                        ? el('div', {
                            className: 'aethermoor-inventory-gain',
                            text: gearAllocationText({ allocation: line.allocation })
                        })
                        : null,
                    line
                        ? el('div', {
                            className: 'aethermoor-vendor-detail',
                            text: `vs current: ${formatAllocationChange(line.allocationChange)}`
                        })
                        : null,
                    line
                        ? makeBlacksmithKeystoneDetails(state.crew, line, services.equipmentLevel)
                        : null,
                    line
                        ? el('div', {
                            className: 'aethermoor-vendor-detail',
                            text: blacksmithPricingSummary(line.pricing)
                        })
                        : null,
                    removeButton('Remove', () => {
                        basket.work.splice(index, 1);
                        refresh();
                    })
                ));
            });

            for (const sale of selectedSales.values()) {
                const line = quote?.sell?.find(entry => entry.key === sale.key) || null;

                orderHost.appendChild(el('div', { className: 'aethermoor-vendor-row' },
                    el('div', {
                        className: 'aethermoor-vendor-name',
                        text: `${sale.isKeystone ? '★ ' : ''}${sale.name || 'Unnamed gear'}`
                    }),
                    el('div', {
                        className: 'aethermoor-vendor-detail',
                        text: `Sell (${sale.location === 'worn' ? 'worn' : 'bag'})` +
                            (line ? ` · +${line.proceeds}s` : '')
                    }),
                    removeButton('Remove', () => {
                        selectedSales.delete(sale.key);
                        refresh();
                    })
                ));
            }

            for (const [stackKey, quantity] of matrixQuantities.entries()) {
                if (quantity <= 0) continue;
                const material = physicalMaterials.find(
                    entry => entry.stackKey === stackKey
                );
                if (!material) continue;
                const line = quote?.sellMatrices?.find(
                    entry => entry.key === stackKey
                ) || null;

                orderHost.appendChild(el('div', { className: 'aethermoor-vendor-row' },
                    el('div', {
                        className: 'aethermoor-vendor-name',
                        style: {
                            color: LOOT_RARITY_INFO[material.rarity]?.color || '#d0d7de'
                        },
                        text: `${matrixDisplayName(material, false)} ×${quantity}`
                    }),
                    el('div', {
                        className: 'aethermoor-vendor-detail',
                        text: line
                            ? `+${line.baseProceeds}s (${line.unitValue}s each)`
                            : 'Sell'
                    }),
                    removeButton('Remove', () => {
                        matrixQuantities.delete(stackKey);
                        refresh();
                    })
                ));
            }
        }

        function renderLedger(quote, error) {
            if (!hasOrderItems()) {
                ledger.textContent = 'No services or sales selected yet.';
                ledger.style.color = '#9caab8';
                confirm.disabled = true;
                return;
            }

            if (error) {
                ledger.textContent = `Resolve the order problem above before confirming.\n${error}`;
                ledger.style.color = '#f87171';
                confirm.disabled = true;
                return;
            }

            if (!quote) {
                confirm.disabled = true;
                return;
            }

            const matrixBonus = quote.matrixSale?.bonusSilver || 0;

            ledger.textContent =
                `Sales +${quote.proceeds}s` +
                (matrixBonus > 0
                    ? ` (incl. +${matrixBonus}s Matrix privilege)`
                    : '') +
                ` · Labor −${quote.cost}s\n` +
                `Purse: ${quote.purseBefore}s → ${quote.purseAfter}s` +
                (quote.shortfall > 0
                    ? ` · SHORT ${quote.shortfall}s`
                    : '') +
                (quote.missingMaterials.length > 0
                    ? '\nMissing: ' + quote.missingMaterials
                        .map(entry => `${matrixDisplayName(entry)} (need ${entry.quantity}, own ${entry.owned})`)
                        .join(', ')
                    : '') +
                '\nClick Confirm to complete the exchange.';

            ledger.style.color = quote.canCommit ? '#ffd166' : '#f87171';
            confirm.disabled = !quote.canCommit;
        }

        function refreshControls() {
            for (const { button, key, isKeystone, tooltip } of saleButtons) {
                const keystoneBlocked = isKeystone && !keystoneSalesAllowed;
                button.setAttribute(
                    'aria-pressed',
                    String(selectedSales.has(key))
                );
                button.disabled = keystoneBlocked;
                button.title = keystoneBlocked
                    ? `${tooltip ? `${tooltip}\n\n` : ''}Protected Keystone Trinket. Enable Keystone sales above to select it.`
                    : (tooltip || '');
            }

            for (const control of matrixControls) {
                const quantity = matrixQuantities.get(control.key) || 0;
                control.count.textContent = ` ×${quantity}`;
                control.minus.disabled = quantity === 0;
                control.plus.disabled = quantity >= control.max;
            }

            const queuedRefits = basket.work.filter(
                order => order.service === 'refit'
            ).length;
            refitSummary.textContent = queuedRefits > 0
                ? `REFIT OWNED EQUIPMENT · ${queuedRefits} in order`
                : `REFIT OWNED EQUIPMENT · ${refittableCount > 0 ? `${refittableCount} available` : 'None owned'}`;

            const selectedMatrixUnits = [...matrixQuantities.values()]
                .reduce((sum, qty) => sum + qty, 0);
            const selectedSellCount = selectedSales.size + selectedMatrixUnits;
            sellSummary.textContent = selectedSellCount > 0
                ? `SELL GEAR & MATRICES · ${selectedSellCount} selected`
                : `SELL GEAR & MATRICES · ${totalSellableItems} available`;
        }

        function refresh() {
            const { quote, error } = requestQuote();
            lastQuote = quote;
            renderOrder(quote, error);
            renderLedger(quote, error);
            refreshControls();
        }

        rebuildCommissionSlot();
        rebuildRefitEquipment();
        refresh();
        document.body.appendChild(panel);
        attachAethermoorWindowGeometry(panel, header, AETHERMOOR_SHOP_GEOMETRY_KEY);
        close.focus();
    }

    async function openAethermoorHerbalistWindow() {
        const { state, settlement } = await readFreeSettlementState('the herbalist');
        const discount = settlementRepDiscount(state, settlement);
        const buyPriceFor = def => Math.floor(def.buyPrice * (100 - discount.herbalistPct) / 100);
        const stock = herbalistStock(state.zone).map(item => ({
            ...item,
            buyPrice: buyPriceFor(item),
            name: cosmeticStockName(state, potionCosmeticStockKey(item.id), item.name)
        }));
        const quantities = new Map();
        const controls = [];
        const repNote = discount.herbalistPct > 0
            ? ` · ${discount.tier} (−${discount.herbalistPct}% purchases)`
            : '';

        const { panel, header, close, columns, ledger } = createShopShell({
            id: 'aethermoor_herbalist_window',
            extraClass: 'aethermoor-herbalist-window',
            ariaLabel: 'Herbalist trade',
            titleText: `System Log // Herbalist · ${settlement.label}`,
            summaryText: `Purse: ${state.crew.purse}s${repNote}\nChoose quantities, then click Confirm.`,
            onConfirm: async (confirm, win) => {
                const choices = [...quantities].map(([key, quantity]) => {
                    const [side, id] = key.split(':');
                    return { side, id, quantity };
                });
                if (choices.length === 0) {
                    toastr.warning('Select at least one potion first.', 'Aethermoor');
                    return;
                }
                confirm.disabled = true;
                try {
                    const committed = await runStoredMechanic({
                        cases: [{ name: 'commit_herbalist_trade', kind: 'herbalist', action: 'commit', basket: { choices } }]
                    });
                    assert(
                        committed?.ok === true && committed.results?.[0]?.ok !== false,
                        committed?.results?.[0]?.error || 'Could not complete exchange'
                    );
                    toastr.success('Herbalist trade completed.', 'Aethermoor');
                    win.remove();
                    if (aethermoorPanelOpen) renderAethermoorTab(aethermoorActiveTab);
                } catch (error) {
                    confirm.disabled = false;
                    toastr.error(error instanceof Error ? error.message : String(error), 'Aethermoor');
                }
            }
        });

        const merchant = el('section', { className: 'aethermoor-trade-column' }, el('h3', { text: 'HERBALIST OFFERS' }));
        const crew = el('section', { className: 'aethermoor-trade-column' }, el('h3', { text: 'CREW OFFERS' }));
        columns.append(merchant, crew);

        function refresh() {
            let cost = 0, proceeds = 0;
            for (const [key, qty] of quantities) {
                const [side, id] = key.split(':');
                const item = consumableDefinition(id);
                if (side === 'buy') cost += buyPriceFor(item) * qty;
                else proceeds += item.sellPrice * qty;
            }
            const remaining = state.crew.purse + proceeds - cost;

            ledger.textContent = `Sales +${proceeds}s · Purchases −${cost}s\nProjected purse: ${remaining}s · Click Confirm to complete trade.`;
            ledger.style.color = remaining < 0 ? '#f87171' : '#ffd166';

            for (const c of controls) {
                const count = quantities.get(c.key) || 0;
                c.count.textContent = ` ×${count}`;
                c.minus.disabled = count === 0;
                c.plus.disabled = c.max !== null ? count >= c.max : c.price > remaining;
            }
        }

        function addRow(container, side, item, maximum = null) {
            const key = `${side}:${item.id}`;
            const minus = el('button', {
                type: 'button',
                text: '−',
                onClick: () => {
                    const next = (quantities.get(key) || 0) - 1;
                    if (next) quantities.set(key, next);
                    else quantities.delete(key);
                    refresh();
                }
            });
            const count = el('span');
            const plus = el('button', {
                type: 'button',
                text: '+',
                onClick: () => {
                    quantities.set(key, (quantities.get(key) || 0) + 1);
                    refresh();
                }
            });

            container.appendChild(el('div', { className: 'aethermoor-vendor-row' },
                el('div', { className: 'aethermoor-vendor-name', text: item.name }),
                el('div', {
                    className: 'aethermoor-vendor-detail',
                    text: `${item.type === 'potion' ? `Restores ${item.heal} HP` : 'Clears eligible debuff stacks'} · ` +
                        `${side === 'buy' ? item.buyPrice : item.sellPrice}s each${maximum === null ? '' : ` · Owned: ${maximum}`}`
                }),
                minus, count, plus
            ));
            controls.push({ key, minus, plus, count, max: maximum, price: item.buyPrice });
        }

        for (const item of stock) addRow(merchant, 'buy', item);
        for (const owned of state.inventory.consumables || []) {
            if (owned.quantity > 0) {
                const def = consumableDefinition(owned.id);
                addRow(crew, 'sell', {
                    id: owned.id,
                    ...def,
                    name: owned.name || cosmeticStockName(state, potionCosmeticStockKey(owned.id), def.name)
                }, owned.quantity);
            }
        }

        refresh();
        document.body.appendChild(panel);
        attachAethermoorWindowGeometry(panel, header, AETHERMOOR_HERBALIST_GEOMETRY_KEY);
        close.focus();
    }

    async function openAethermoorInnWindow() {
        const { state, settlement } = await readFreeSettlementState('inn services');
        const discount = settlementRepDiscount(state, settlement);
        const roomDescriptions = {
            common_room: 'Shared common-room bunk · Restores full HP immediately',
            private_room: 'Private room for the crew · Restores full HP immediately',
            luxurious_room: 'Extravagant suite · Restores full HP immediately'
        };
        const repNote = discount.innFlatOff > 0
            ? ` · ${discount.tier} (−${discount.innFlatOff}s on rooms of 3s+)`
            : '';

        let selectedRoomId = null;
        const roomButtons = [];

        const costForRoom = service => {
            if (!service) return { rawCost: 0, off: 0, cost: 0 };
            const rawCost = service.price;
            const off = rawCost >= 3 ? discount.innFlatOff : 0;
            return { rawCost, off, cost: rawCost - off };
        };

        const { panel, header, close, columns, ledger } = createShopShell({
            id: 'aethermoor_inn_window',
            extraClass: 'aethermoor-inn-window',
            ariaLabel: 'Inn lodging',
            titleText: `System Log // Inn Lodging · ${settlement.label}`,
            confirmText: 'Confirm',
            summaryText:
                `Purse: ${state.crew.purse}s${repNote}\n` +
                'Renting a room restores full HP immediately and notifies the GM of the payment only (so you can eat and chat before heading to bed).\n' +
                'Meals, drinks, breakfasts, and baths are billed automatically from roleplay.',
            onConfirm: async (confirm, win) => {
                const service = INN_SERVICES.find(s => s.id === selectedRoomId);
                if (!service) {
                    toastr.warning('Select a room first.', 'Aethermoor');
                    return;
                }
                const { cost } = costForRoom(service);
                confirm.disabled = true;
                try {
                    const committed = await runStoredMechanic({
                        cases: [{
                            name: 'commit_inn_services',
                            kind: 'inn',
                            action: 'commit',
                            basket: { choices: [{ id: service.id, quantity: 1 }] }
                        }]
                    });
                    assert(
                        committed?.ok === true && committed.results?.[0]?.ok !== false,
                        committed?.results?.[0]?.error || 'Could not rent room'
                    );
                    clearAethermoorQueuedInn();
                    const updated = getContext().chatMetadata?.[AETHERMOOR_METADATA_KEY]?.state;
                    if (updated) updateAethermoorStatusStrip(updated);
                    toastr.success(
                        `Rented ${service.label} (−${cost}s · Full HP restored).`,
                        'Aethermoor'
                    );
                    win.remove();
                    if (aethermoorPanelOpen) renderAethermoorTab(aethermoorActiveTab);
                } catch (error) {
                    confirm.disabled = false;
                    toastr.error(error instanceof Error ? error.message : String(error), 'Aethermoor');
                }
            }
        });

        columns.style.gridTemplateColumns = '1fr';
        const column = el('section', { className: 'aethermoor-trade-column' }, el('h3', { text: 'LODGING (PER NIGHT)' }));

        function refresh() {
            const service = INN_SERVICES.find(s => s.id === selectedRoomId) || null;
            const { off, cost } = costForRoom(service);
            const remaining = state.crew.purse - cost;

            ledger.textContent = service
                ? `${service.label} −${cost}s${off > 0 ? ` (−${off}s standing discount)` : ''} · Projected purse: ${remaining}s\nClick Confirm to pay and restore full HP immediately.`
                : `Select a room above · Purse: ${state.crew.purse}s`;
            ledger.style.color = remaining < 0 ? '#f87171' : '#ffd166';

            for (const { button, room } of roomButtons) {
                const roomCost = costForRoom(room).cost;
                const isSelected = selectedRoomId === room.id;
                button.setAttribute('aria-pressed', String(isSelected));
                button.disabled = !isSelected && state.crew.purse < roomCost;
            }
        }

        for (const service of INN_SERVICES) {
            const { off, cost } = costForRoom(service);
            const priceLabel = off > 0 ? `${cost}s (was ${service.price}s)` : `${service.price}s`;
            const button = el('button', {
                type: 'button',
                className: 'aethermoor-trade-option',
                onClick: () => {
                    selectedRoomId = selectedRoomId === service.id ? null : service.id;
                    refresh();
                }
            },
                el('div', { className: 'aethermoor-vendor-name', text: `${service.label} · ${priceLabel}` }),
                el('div', {
                    className: 'aethermoor-vendor-detail',
                    text: roomDescriptions[service.id] || 'Restores full HP immediately'
                })
            );
            column.appendChild(button);
            roomButtons.push({ button, room: service });
        }

        columns.appendChild(column);
        refresh();
        document.body.appendChild(panel);
        attachAethermoorWindowGeometry(panel, header, AETHERMOOR_INN_GEOMETRY_KEY);
        close.focus();
    }

    const AETHERMOOR_INV_DRAWERS_KEY = 'aethermoorInventoryDrawers';

    function readInventoryDrawerStates() {
        try {
            const parsed = JSON.parse(localStorage.getItem(AETHERMOOR_INV_DRAWERS_KEY) || '{}');
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch (_error) {
            return {};
        }
    }

    function saveInventoryDrawerState(key, isOpen) {
        try {
            const current = readInventoryDrawerStates();
            current[key] = Boolean(isOpen);
            localStorage.setItem(AETHERMOOR_INV_DRAWERS_KEY, JSON.stringify(current));
        } catch (_error) {
            // Ignore storage errors in restricted contexts.
        }
    }

function inventorySlotDiff(gear, item, compareSlot) {
    const candidateBonus = gearBonus(
        item.owner,
        compareSlot,
        item
    );

    const wornBonus = gearBonus(
        item.owner,
        compareSlot,
        gear[item.owner]?.[compareSlot] || null
    );

    const diffs = [
        ['atk', 'ATK'],
        ['def', 'DEF'],
        ['hp', 'MaxHP'],
        ['luk', 'FIN']
    ]
        .map(([key, label]) => ({
            diff:
                Number(candidateBonus[key] || 0) -
                Number(wornBonus[key] || 0),
            label
        }))
        .filter(entry => entry.diff !== 0);

    if (diffs.length === 0) {
        return {
            text: 'Equal to worn gear',
            className: 'aethermoor-inventory-neutral',
            isUpgrade: false,
            hasTradeoff: false
        };
    }

    const positive = diffs.filter(entry => entry.diff > 0);
    const negative = diffs.filter(entry => entry.diff < 0);
    const isUpgrade = positive.length > 0 && negative.length === 0;
    const isDowngrade = negative.length > 0 && positive.length === 0;

    return {
        diffs,
        text: diffs
            .map(entry =>
                `${entry.diff > 0 ? '+' : ''}${entry.diff} ${entry.label}`
            )
            .join(' · '),

        className: isUpgrade
            ? 'aethermoor-inventory-gain'
            : isDowngrade
                ? 'aethermoor-inventory-loss'
                : 'aethermoor-inventory-neutral',
        isUpgrade,
        hasTradeoff: positive.length > 0 && negative.length > 0
    };
}

    function makeGearDiff(result, prefix = '') {
        const line = el('span', {
            className: 'aethermoor-bag-card-diff aethermoor-inventory-neutral'
        });

        if (prefix) line.append(prefix);

        if (!result.diffs?.length) {
            line.append(result.text);
            return line;
        }

        result.diffs.forEach(({ diff, label }, index) => {
            if (index > 0) line.append(' · ');
            line.appendChild(el('span', {
                className: diff > 0
                    ? 'aethermoor-inventory-gain'
                    : 'aethermoor-inventory-loss',
                text: `${diff > 0 ? '+' : ''}${diff} ${label}`
            }));
        });

        return line;
    }

    async function renderInventoryTab(host) {
        const snapshot = await loadTabSnapshot(host, 'INVENTORY', 'world');
        if (!snapshot) return;
        const state = snapshot.state;
        const inventory = state.inventory || {};
        const gear = state.crew?.gear || {};
        const rarityClass = item => `aethermoor-rarity-${String(item?.rarity || 'common').toLowerCase()}`;
        const drawerStates = readInventoryDrawerStates();

        host.replaceChildren();
        markCampaignViewRendered(snapshot);

        function makeInventoryDrawer(key, summaryText, { empty = false, highlight = null } = {}, ...children) {
            return el('details', {
                className: 'aethermoor-inv-drawer',
                open: Boolean(drawerStates[key]),
                dataset: {
                    ...(empty ? { empty: 'true' } : {}),
                    ...(highlight ? { highlight } : {})
                },
                onToggle: event => saveInventoryDrawerState(key, event.currentTarget.open)
            },
                el('summary', { className: 'aethermoor-ui-heading', text: summaryText }),
                el('div', { className: 'aethermoor-inv-drawer-body' }, ...children)
            );
        }

        // 1. Top Launcher: Character Sheet, Paper Doll & Bag Reserves
        const bag = inventory.bagReserves || [];
        const tansyFilled = TANSY_SLOTS.filter(s => Number(gear.tansy?.[s]?.stat ?? gear.tansy?.[s]?.rawStat) > 0).length;
        const qtikFilled = QTIK_SLOTS.filter(s => Number(gear.qtik?.[s]?.stat ?? gear.qtik?.[s]?.rawStat) > 0).length;

        const upgradeCount = bag.filter(item => {
            if (!item?.owner || !item.slot || item.classRestricted === true) return false;
            if (!['tansy', 'qtik'].includes(item.owner)) return false;
            const isRing = item.slot === 'ring1' || item.slot === 'ring2';
            if (isRing) {
                return inventorySlotDiff(gear, item, 'ring1').isUpgrade ||
                    inventorySlotDiff(gear, item, 'ring2').isUpgrade;
            }
            const worn = gear[item.owner]?.[item.slot];
            if (item.trinket?.id && worn?.trinket?.id &&
                item.trinket.id !== worn.trinket.id) {
                return false;
            }
            return inventorySlotDiff(gear, item, item.slot).isUpgrade;

        }).length;

        const sheetSummary =
            `Tansy: ${tansyFilled}/${TANSY_SLOTS.length} · ` +
            `Q'tik: ${qtikFilled}/${QTIK_SLOTS.length} · ` +
            `Bag: ${bag.length}` +
            (upgradeCount > 0 ? ` (${upgradeCount} upgrade${upgradeCount === 1 ? '' : 's'})` : '');

        const sheetSection = makeAethermoorSection('CHARACTER SHEET & GEAR', sheetSummary, 'world');
        sheetSection.appendChild(makeAethermoorAction('Open Character Sheet & Gear', 'world', async () => {
            const existing = document.getElementById('aethermoor_charsheet_window');

            if (existing) {
                existing.remove();

                if (
                    aethermoorCharacterSheetViewKey?.metadata ===
                    getContext().chatMetadata
                ) {
                    aethermoorCharacterSheetViewKey = null;
                }

                return;
            }

            try {
                await openAethermoorCharacterSheetWindow();
            } catch (error) {
                toastr.error(error instanceof Error ? error.message : String(error), 'Aethermoor');
            }
        }));
        host.appendChild(sheetSection);

        // 2. Potions & Tonics Drawer
        const consumableEntries = (inventory.consumables || []).filter(item => item?.quantity > 0);
        let potionCount = 0;
        let tonicCount = 0;
        for (const entry of consumableEntries) {
            const def = consumableDefinition(entry.id);
            if (def?.type === 'tonic') tonicCount += entry.quantity;
            else potionCount += entry.quantity;
        }

        const inActiveCombat = state.encounter?.status === 'active';
        const crewStats = consumableEntries.length > 0 ? derived(state.crew) : null;
        const potionNodes = consumableEntries.length === 0
            ? [el('div', { className: 'aethermoor-ui-text', text: 'None in shared stock.' })]
            : consumableEntries.map(item => {
                const definition = consumableDefinition(item.id);
                const actionNodes = definition?.type === 'potion'
                    ? [['qtik', "Use on Q'tik"], ['tansy', 'Use on Tansy']].map(([recipient, label]) => {
                        const currentHp = state.crew?.[recipient]?.hp ?? 0;
                        const maxHp = recipient === 'qtik' ? crewStats.qtikMaxHp : crewStats.tansyMaxHp;
                        const fullHp = currentHp >= maxHp;
                        const use = el('button', {
                            type: 'button',
                            text: label,
                            disabled: inActiveCombat || fullHp,
                            title: inActiveCombat
                                ? 'Use potions from the Combat tab during an active fight.'
                                : fullHp
                                    ? `${recipient === 'qtik' ? "Q'tik" : 'Tansy'} is already at full HP.`
                                    : null,
                            onClick: async () => {
                                use.disabled = true;
                                try {
                                    await runAethermoorPanelCase(
                                        host,
                                        'inventory',
                                        { name: `use_${item.id}_${recipient}`, kind: 'consumable', action: 'use', item: item.id, quantity: 1, recipient },
                                        `${consumableDisplayName(item)} used on ${recipient === 'qtik' ? "Q'tik" : 'Tansy'}.`
                                    );
                                } finally {
                                    use.disabled = false;
                                }
                            }
                        });
                        return use;
                    })
                    : [el('div', { className: 'aethermoor-inventory-neutral', text: 'Combat use only.' })];

                return el('div', { className: 'aethermoor-inventory-item' },
                    el('div', { className: 'aethermoor-inventory-item-main' },
                        el('div', { className: `aethermoor-vendor-name ${rarityClass(item)}`, text: `${consumableDisplayName(item)} ×${item.quantity}` }),
                        definition?.type === 'tonic'
                            ? el('div', { className: 'aethermoor-vendor-detail', text: 'Cleansing tonic · combat use' })
                            : null
                    ),
                    el('div', { className: 'aethermoor-inventory-item-actions' }, actionNodes)
                );
            });

        host.appendChild(makeInventoryDrawer(
            'potions',
            `POTIONS (${potionCount}) · TONICS (${tonicCount})`,
            { empty: consumableEntries.length === 0 },
            ...potionNodes
        ));

        // 3. Curios Drawer
        const curios = inventory.curios || [];
        const curioBonusPct = achievementPrivileges(state.crew).curioResalePct;
        const curioPayout = curio => amountWithPercentageBonus(
            Math.max(0, Number(curio?.value || 0)),
            curioBonusPct
        );
        const curioTotalSilver = curios.reduce((sum, entry) => sum + curioPayout(entry), 0);
        const curioNodes = curios.length === 0
            ? [el('div', { className: 'aethermoor-ui-text', text: 'No curios in inventory.' })]
            : curios.map(curio => {
                const payout = curioPayout(curio);
                const sell = el('button', {
                    type: 'button',
                    text: `Sell (+${payout}s)`,
                    onClick: async () => {
                        sell.disabled = true;
                        try {
                            await runAethermoorPanelCase(
                                host,
                                'inventory',
                                { name: `sell_curio_${curio.id}`, kind: 'curio', action: 'sell', curioId: curio.id },
                                `Sold ${curio.name} for +${payout}s.`
                            );
                        } finally {
                            sell.disabled = false;
                        }
                    }
                });
                const remove = el('button', {
                    type: 'button',
                    text: 'Remove',
                    onClick: async () => {
                        remove.disabled = true;
                        try {
                            await runAethermoorPanelCase(
                                host,
                                'inventory',
                                { name: `remove_curio_${curio.id}`, kind: 'curio', action: 'remove', curioId: curio.id },
                                `Removed ${curio.name}.`
                            );
                        } finally {
                            remove.disabled = false;
                        }
                    }
                });

                return el('div', { className: 'aethermoor-inventory-item' },
                    el('div', { className: 'aethermoor-inventory-item-main' },
                        el('div', { className: `aethermoor-vendor-name ${rarityClass(curio)}`, text: curio.name || 'Unnamed curio' }),
                        el('div', {
                            className: 'aethermoor-vendor-detail',
                            text: `${zoneDisplayName(state, curio.zone)} (z${curio.zone}) · Value ${payout}s` +
                                (curioBonusPct > 0 ? ` (base ${curio.value}s +${curioBonusPct}%)` : '')
                        })
                    ),
                    el('div', { className: 'aethermoor-inventory-item-actions' }, sell, remove)
                );
            });

        host.appendChild(makeInventoryDrawer(
            'curios',
            curios.length > 0 ? `CURIOS (${curios.length} · ${curioTotalSilver}s)` : 'CURIOS (0)',
            { empty: curios.length === 0, highlight: curios.length > 0 ? 'gold' : null },
            ...curioNodes
        ));

                // Aether Matrices Drawer
        const matrices = inventory.matrices || [];
        const matrixTotal = matrices.reduce(
            (sum, stack) => sum + Number(stack?.quantity || 0), 0
        );
        const matrixNodes = matrices.length === 0
            ? [el('div', {
                className: 'aethermoor-ui-text',
                text: 'No Aether Matrices in stock. Uncommon or better Matrices are found while adventuring and spent at a Blacksmith to commission or refit equipment.'
            })]
            : [...matrices]
                .sort((first, second) =>
                    (AETHER_MATRIX_CATALOG[second.rarity]?.rank || 0) -
                        (AETHER_MATRIX_CATALOG[first.rarity]?.rank || 0) ||
                    Number(second.rawStat || 0) - Number(first.rawStat || 0)
                )

                .map(stack => {
                    const rarityColor =
                        LOOT_RARITY_INFO[String(stack.rarity).toLowerCase()]?.color ||
                        '#d0d7de';

                    return el('div', { className: 'aethermoor-inventory-item' },
                        el('div', { className: 'aethermoor-inventory-item-main' },
                            el('div', {
                                className: 'aethermoor-vendor-name',
                                style: { color: rarityColor },
                                text: matrixDisplayName(stack, true)
                            }),
                            el('div', {
                                className: 'aethermoor-vendor-detail',
                                text: 'Universal crafting material · Commission or refit equipment at a Blacksmith'
                            })
                        )
                    );
                });

        host.appendChild(makeInventoryDrawer(
            'matrices',
            matrixTotal > 0
                ? `AETHER MATRICES (${matrixTotal})`
                : 'AETHER MATRICES (0)',
            { empty: matrices.length === 0, highlight: matrixTotal > 0 ? 'gold' : null },
            ...matrixNodes
        ));

        // 4. Purse Drawer
        const purseAmount = el('input', {
            type: 'number',
            min: '1',
            placeholder: 'Silver amount',
            className: 'text_pole'
        });

        async function adjustPurse(action, button) {
            const amount = Number(purseAmount.value);
            if (!Number.isInteger(amount) || amount < 1) {
                toastr.warning('Enter a whole silver amount of at least 1.', 'Aethermoor');
                return;
            }
            button.disabled = true;
            try {
                await runAethermoorPanelCase(
                    host,
                    'inventory',
                    { name: `manual_purse_${action}`, kind: 'currency', action, amount },
                    action === 'spend' ? `Deducted ${amount}s.` : `Added ${amount}s.`
                );
            } finally {
                button.disabled = false;
            }
        }

        const spendButton = makeAethermoorAction('− Spend', 'world', () => adjustPurse('spend', spendButton));
        spendButton.style.textAlign = 'center';
        const earnButton = makeAethermoorAction('+ Earn', 'world', () => adjustPurse('earn', earnButton));
        earnButton.style.textAlign = 'center';

        host.appendChild(makeInventoryDrawer(
            'purse',
            `PURSE · ${state.crew.purse}s`,
            {},
            el('div', { className: 'aethermoor-ui-text', text: 'Add or deduct silver from fictional sales, meals, tips, or sundries.' }),
            purseAmount,
            el('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' } }, spendButton, earnButton)
        ));

        // 5. Supplies Drawer
        const supplies = supplyEntries(inventory);
        const supplyNodes = supplies.length === 0
            ? [el('div', { className: 'aethermoor-ui-text', text: 'No carried supplies recorded.' })]
            : supplies.map(entry => {
                const row = el('div', { className: 'aethermoor-inventory-item' });

                const renderView = () => {
                    const editBtn = el('button', {
                        type: 'button',
                        text: 'Edit',
                        onClick: renderEdit
                    });
                    const removeBtn = el('button', {
                        type: 'button',
                        text: 'Remove',
                        onClick: async () => {
                            removeBtn.disabled = true;
                            try {
                                await runAethermoorPanelCase(
                                    host,
                                    'inventory',
                                    {
                                        name: `manual_supply_remove_${entry.id}`,
                                        kind: 'supplies',
                                        action: 'remove',
                                        id: entry.id,
                                        manual: true
                                    },
                                    `Removed supply: ${entry.id}.`
                                );
                            } finally {
                                removeBtn.disabled = false;
                            }
                        }
                    });

                    row.className = 'aethermoor-inventory-item';
                    row.replaceChildren(
                        el('div', { className: 'aethermoor-inventory-item-main' },
                            el('div', { className: 'aethermoor-vendor-name', text: entry.text }),
                            el('div', { className: 'aethermoor-vendor-detail', text: `id: ${entry.id}` })
                        ),
                        el('div', { className: 'aethermoor-inventory-item-actions' }, editBtn, removeBtn)
                    );
                };

                const renderEdit = () => {
                    const editInput = el('input', {
                        type: 'text',
                        className: 'text_pole',
                        value: entry.text,
                        maxLength: 200
                    });
                    const saveBtn = el('button', {
                        type: 'button',
                        text: 'Save',
                        onClick: async () => {
                            const nextText = editInput.value.trim();
                            if (!nextText) {
                                toastr.warning('Supply description cannot be empty.', 'Aethermoor');
                                return;
                            }
                            saveBtn.disabled = true;
                            try {
                                await runAethermoorPanelCase(
                                    host,
                                    'inventory',
                                    {
                                        name: `manual_supply_edit_${entry.id}`,
                                        kind: 'supplies',
                                        action: 'set',
                                        id: entry.id,
                                        text: nextText,
                                        manual: true
                                    },
                                    `Updated supply: ${entry.id}.`
                                );
                            } finally {
                                saveBtn.disabled = false;
                            }
                        }
                    });
                    const cancelBtn = el('button', {
                        type: 'button',
                        text: 'Cancel',
                        onClick: renderView
                    });

                    editInput.addEventListener('keydown', event => {
                        if (event.key === 'Enter') {
                            event.preventDefault();
                            saveBtn.click();
                        } else if (event.key === 'Escape') {
                            event.preventDefault();
                            renderView();
                        }
                    });

                    row.className = 'aethermoor-inventory-item aethermoor-inventory-item-stacked';
                    row.replaceChildren(
                        editInput,
                        el('div', { className: 'aethermoor-inventory-item-actions' }, saveBtn, cancelBtn)
                    );
                    editInput.focus();
                };

                renderView();
                return row;
            });

        const addSupplyInput = el('input', {
            type: 'text',
            className: 'text_pole',
            maxLength: 200,
            placeholder: 'Add supply (e.g. 2 oiled-canvas bedrolls)'
        });
        const addSupplyBtn = makeAethermoorAction('+ Add Supply', 'world', async () => {
            const text = addSupplyInput.value.trim();
            if (!text) {
                toastr.warning('Enter a supply description first.', 'Aethermoor');
                return;
            }
            addSupplyBtn.disabled = true;
            try {
                await runAethermoorPanelCase(
                    host,
                    'inventory',
                    {
                        name: 'manual_supply_add',
                        kind: 'supplies',
                        action: 'set',
                        text,
                        manual: true
                    },
                    'Supply added.'
                );
            } finally {
                addSupplyBtn.disabled = false;
            }
        });
        addSupplyInput.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                event.preventDefault();
                addSupplyBtn.click();
            }
        });

        host.appendChild(makeInventoryDrawer(
            'supplies',
            `SUPPLIES (${supplies.length})`,
            { empty: supplies.length === 0 },
            el('div', {
                className: 'aethermoor-ui-text',
                text: 'Carried supplies shared with the GM in every handoff. Each item persists until updated or removed.'
            }),
            ...supplyNodes,
            addSupplyInput,
            addSupplyBtn
        ));
    }
    function gearAllocationEntries(item) {
    const allocation = item?.allocation || (
        item?.owner &&
        item?.slot &&
        !item.classRestricted &&
        gearItemStat(item) > 0
            ? gearBonus(item.owner, item.slot, item)
            : {}
    );
    const entries = [];

    const labels = [
        ['atk', 'ATK'],
        ['def', 'DEF'],
        ['hp', 'MaxHP'],
        ['luk', 'FIN']
    ];

    for (const [key, label] of labels) {
        const value = Number(allocation[key] || 0);
        if (value > 0) {
            entries.push({ key, label, value });
        }
    }

    return entries;
}

function gearAllocationText(item, separator = ' · ') {
    return gearAllocationEntries(item)
        .map(entry => `+${entry.value} ${entry.label}`)
        .join(separator);
}

function gearItemStat(item) {
    return Number(item?.stat ?? item?.rawStat ?? 0);
}

function gearRarityColor(item) {
    const rarityKey =
        String(item?.rarity || 'common').toLowerCase();

    return (
        item?.rarityColor ||
        LOOT_RARITY_INFO[rarityKey]?.color ||
        '#ffffff'
    );
}

function gearOwnerLabel(owner) {
    return owner === 'qtik' ? "Q'tik" : 'Tansy';
}

function gearDisplaySlot(slot) {
    if (slot === 'ring1') return 'Ring 1';
    if (slot === 'ring2') return 'Ring 2';
    return GEAR_SLOT_LABELS[slot] || slot;
}

function gearItemSummary(item) {
    const stat = gearItemStat(item);
    const allocation = gearAllocationText(item);

    return [
        stat > 0 ? `S${stat}` : null,
        allocation || null,
        item?.bound === true ? 'Bound' : 'Unbound'
    ].filter(Boolean).join(' · ');
}

    function keystoneShortEffect(item, stats, level, equipmentLevel = 1) {
        if (!item?.trinket?.id) return '';
        switch (item.trinket.id) {
            case 'magpie_fang': {
                const profile = magpieSalvageProfile(item, stats.luk, equipmentLevel);
                return `${profile.packRate.toFixed(1)}%/pack · ${profile.rareChance}% Rare`;
            }
            case 'umbral_ward': {
                const power = trinketBudget(item, stats.luk);
                return `absorbs ${power} Veil/turn · 1 weasel`;
            }
            case 'thorns_ward': {
                const reflected = Math.max(2, Math.round(
                    gearItemStat(item) * 1.5 + stats.def * 0.5
                ));
                return `reflects ${reflected} dmg/turn`;
            }
            case 'permafrost_seal':
                return '2 Ice Patches/fight · anti-spike';
            default:
                return item.trinket.summary || '';
        }
    }

    function keystoneEffectText(item, stats, level, equipmentLevel = 1) {
        if (!item?.trinket?.id) return 'No Keystone ability';
        switch (item.trinket.id) {
            case 'magpie_fang': {
                const profile = magpieSalvageProfile(item, stats.luk, equipmentLevel);
                return `Hidden Matrix salvage: +${profile.packRate.toFixed(1)}% per Pack (2× Elite, 3× Boss) · ${profile.rareChance}% Rare / ${100 - profile.rareChance}% Uncommon on payout (FIN & stat scaled vs. regional Lv ${equipmentLevel}; Tansy standing at victory).`;
            }
            case 'umbral_ward': {
                const power = trinketBudget(item, stats.luk);
                return `1/turn: sacrifices 1 loose Shadow-Weasel to absorb up to ${power} incoming Veil damage (round(1.5× stat + 0.3× FIN)).`;
            }
            case 'thorns_ward': {
                const reflected = Math.max(2, Math.round(
                    gearItemStat(item) * 1.5 + stats.def * 0.5
                ));
                return `1/turn: reflects ${reflected} damage on the first frontline hit at normal DEF (scales with item stat & effective DEF).`;
            }
            case 'permafrost_seal':
                return '2 Ice Patch charges per fight (+1); Ice Patch suppresses enemy roll-6 spikes on Exchanges 2–3.';
            default:
                return item.trinket.summary || 'Keystone ability';
        }
    }

    function projectKeystoneStats(crew, owner, slot, item) {
        const candidateCrew = clone(crew);
        candidateCrew.gear[owner][slot] = {
            ...item,
            owner,
            slot,
            stat: gearItemStat(item)
        };
        return derived(candidateCrew);
    }

    function makeBlacksmithKeystoneDetails(crew, line, equipmentLevel = 1) {
        if (!line?.isKeystone || !line?.trinket?.id) return null;

        const candidate = {
            owner: line.owner,
            slot: line.slot,
            stat: line.rawStat,
            rawStat: line.rawStat,
            allocation: line.allocation,
            trinket: line.trinket
        };

        const currentStats = derived(crew);
        const projected = projectKeystoneStats(crew, line.owner, line.slot, candidate);
        const rows = [];

        const detailLine = (prefix, text, color) => el('div', { style: { color } },
            prefix ? el('b', { text: `${prefix} ` }) : null,
            text
        );

        if (line.service === 'refit' && line.original?.trinket?.id) {
            const inBag = line.delivery === 'bag';
            const beforeStats = inBag
                ? projectKeystoneStats(crew, line.owner, line.slot, line.original)
                : currentStats;
            rows.push(
                detailLine(
                    inBag ? 'Before (if equipped):' : 'Current:',
                    `${line.original.trinket.name} — ${keystoneEffectText(line.original, beforeStats, crew.level, equipmentLevel)}`,
                    '#9caab8'
                ),
                detailLine(
                    inBag ? 'After refit (if equipped):' : 'After refit:',
                    `${line.trinket.name} — ${keystoneEffectText(candidate, projected, crew.level, equipmentLevel)}`,
                    '#4ade80'
                )
            );
        } else {
            const worn = equippedTrinket(crew, line.owner);
            const toBag = line.delivery === 'bag';

            if (worn && !toBag) {
                const sameAbility = worn.trinket.id === line.trinket.id;
                rows.push(
                    detailLine(
                        sameAbility ? 'Current:' : 'Lose:',
                        `${worn.trinket.name} — ${keystoneEffectText(worn, currentStats, crew.level, equipmentLevel)}`,
                        sameAbility ? '#9caab8' : '#f87171'
                    ),
                    detailLine(
                        sameAbility ? 'New:' : 'Gain:',
                        `${line.trinket.name} — ${keystoneEffectText(candidate, projected, crew.level, equipmentLevel)}`,
                        '#4ade80'
                    )
                );
            } else {
                if (worn && toBag) {
                    rows.push(detailLine(
                        'Worn now:',
                        `${worn.trinket.name} — ${keystoneEffectText(worn, currentStats, crew.level, equipmentLevel)}`,
                        '#9caab8'
                    ));
                }
                rows.push(detailLine(
                    toBag ? `★ ${line.trinket.name} (if equipped):` : `★ ${line.trinket.name}:`,
                    keystoneEffectText(candidate, projected, crew.level, equipmentLevel),
                    '#ffd166'
                ));
            }
        }

        let scalingNote = null;
        if (line.trinket.id === 'magpie_fang') {
            const profile = magpieSalvageProfile(candidate, projected.luk, equipmentLevel);
            scalingNote =
                `Projected FIN${line.delivery === 'bag' ? ' if equipped' : ''}: ` +
                `${projected.luk} vs. regional baseline ${profile.baselineFin} FIN ` +
                '(investing past baseline accelerates salvage & Rare odds)';
        } else if (line.trinket.id === 'umbral_ward') {
            scalingNote =
                `Projected FIN${line.delivery === 'bag' ? ' if equipped' : ''}: ` +
                `${projected.luk} (linear scaling: +0.30 Veil absorb per FIN)`;
        } else if (line.trinket.id === 'thorns_ward') {
            scalingNote =
                `Projected DEF${line.delivery === 'bag' ? ' if equipped' : ''}: ` +
                `${projected.def} (normal stance; Bodyguard & DEF debuffs adjust live reflect)`;
        } else if (line.trinket.id === 'permafrost_seal') {
            scalingNote =
                'Ability does not scale with stat — stronger Matrices boost this amulet’s +DEF & +MaxHP.';
        }

        if (scalingNote) {
            rows.push(el('div', {
                style: { color: '#9caab8', fontSize: '10px', marginTop: '2px' },
                text: scalingNote
            }));
        }

        return el('div', { className: 'aethermoor-smith-keystone' }, ...rows);
    }

    function makeKeystoneComparison(crew, item, stats, equipmentLevel = 1) {
        const worn = equippedTrinket(crew, item.owner);
        const projected = projectKeystoneStats(crew, item.owner, item.slot, item);
        const sameAbility = worn?.trinket?.id === item.trinket.id;

        const line = (prefix, gear, values, color) => el('div', {
            style: {
                color,
                font: '11px/1.45 Segoe UI, sans-serif',
                overflowWrap: 'anywhere'
            },
            text: `${prefix} ${gear.trinket.name}: ${keystoneEffectText(gear, values, crew.level, equipmentLevel)}`
        });

        return el('div', {
            style: {
                display: 'grid', gap: '4px', padding: '6px 0',
                borderTop: '1px solid #35294c'
            }
        },
            worn ? line(sameAbility ? 'Current:' : 'Lose:', worn, stats,
                sameAbility ? '#9caab8' : '#f87171') : null,
            line(sameAbility ? 'New:' : 'Gain:', item, projected, '#4ade80')
        );
    }

    async function openAethermoorCharacterSheetWindow(inPlace = false) {
        addAethermoorPanelStyles();
        const metadata = getContext().chatMetadata;
        const snapshot = await readStoredCombatState();
        assert(getContext().chatMetadata === metadata, 'Chat changed before the character sheet could open');
        const state = snapshot.state;
        aethermoorCharacterSheetViewKey = {
            metadata,
            revision: snapshot.revision
        };
        const crew = state.crew;
        const stats = derived(crew);
        const shadows = shadowMechanics(crew);
        const ach = achievementBonuses(crew);
        const gear = crew.gear || {};
        const bag = state.inventory?.bagReserves || [];
        const level = crew.level;
        const equipmentLevel = zoneEquipmentLevel(state);
        const maxSlots = 3 + Math.floor(level / 2);
        const rarityClass = item => `aethermoor-rarity-${String(item?.rarity || 'common').toLowerCase()}`;
        let gearAtk = 0, gearLuk = 0, gearTansyHp = 0, gearDef = 0, gearQtikHp = 0;
        for (const slot of TANSY_SLOTS) {
            const b = gearBonus('tansy', slot, gear.tansy?.[slot]);
            gearAtk += b.atk; gearLuk += b.luk; gearTansyHp += b.hp;
        }
        for (const slot of QTIK_SLOTS) {
            const b = gearBonus('qtik', slot, gear.qtik?.[slot]);
            gearDef += b.def; gearQtikHp += b.hp;
        }

        const baseAtk = 2 * level;
        const weaselAtk = 2 * crew.weasels.active;
        const fireBonus = Math.max(3, Math.floor(stats.atk / 5));
        const bodyguardDef = Math.max(2, Math.floor(stats.def / 3));
        const fleeBonus = Math.min(3, Math.floor(stats.luk / 5));
        const vitalsPierce = Math.floor((crew.weasels.active + shadows.slots) / 2);
        const momentumQuota = 1 + Math.floor(Math.max(0, maxSlots - shadows.slots) / 4);
        const existingPanel = inPlace ? document.getElementById('aethermoor_charsheet_window') : null;
        if (!inPlace) document.getElementById('aethermoor_charsheet_window')?.remove();
        const savedBodyScrollTop = existingPanel?.querySelector('.aethermoor-charsheet-body')?.scrollTop || 0;
        const savedBagScrollTop = existingPanel?.querySelector('.aethermoor-charsheet-bag-scroll')?.scrollTop || 0;
        const statCards = [
            {
                label: 'Crew ATK', value: String(stats.atk), sub: `Ice Melee: +${fireBonus}/exch`, accent: '#ef4444',
                tooltip: `CREW ATTACK (${stats.atk})\n• Base (2 × Lv ${level}): +${baseAtk}\n• Active Weasels (${crew.weasels.active} × 2): +${weaselAtk}\n• Active Shadows: +${shadows.attack}\n• Tansy Gear: +${gearAtk}\n• Achievements: +${ach.atk}\n\nEFFECTS:\n• Physical Hit: (Effective ATK − Target DEF + 1d6)\n• Ice Melee Bonus: +${fireBonus} Frost dmg/exch (max(3, floor(ATK / 5)), ignores ATK debuffs)\n• Boss Gear Check: Must exceed Boss DEF to deal damage.`
            },
            {
                label: 'Frontline DEF', value: String(stats.def), sub: `Bodyguard: +${bodyguardDef} DEF`, accent: '#38bdf8',
                tooltip: `FRONTLINE DEFENSE (${stats.def})\n• Base (Lv ${level}): +${level}\n• Q'tik Bulwark Gear: +${gearDef}\n• Achievements: +${ach.def}\n\nEFFECTS:\n• Reduces enemy frontline Base Bleed: max(1, round((Lead Enemy ATK − Effective DEF) / 10))\n• Bodyguard Stance: Adds +${bodyguardDef} DEF (max(2, floor(DEF / 3))) and reduces Base Bleed by 1.`
            },
            (() => {
                const wornTansy = equippedTrinket(crew, 'tansy');
                const finSub = wornTansy?.trinket?.id === 'magpie_fang'
                    ? (() => {
                        const p = magpieSalvageProfile(wornTansy, stats.luk, equipmentLevel);
                        return `Magpie: ${p.packRate.toFixed(1)}%/pack (${p.rareChance}% R) · Flee: +${fleeBonus}`;
                    })()
                    : wornTansy?.trinket?.id === 'umbral_ward'
                        ? `Umbral: ${trinketBudget(wornTansy, stats.luk)} Veil · Flee: +${fleeBonus}`
                        : `Umbral: +${Math.round(stats.luk * 0.30)} Veil · Flee: +${fleeBonus}`;

                return {
                    label: 'Crew FIN',
                    value: String(stats.luk),
                    sub: finSub,
                    accent: '#ffd166',
                    tooltip:
                        `CREW FINESSE (${stats.luk})\n` +
                        `• Base (floor(Lv ${level} / 2)): +${Math.floor(level / 2)}\n` +
                        `• Tansy Gear: +${gearLuk}\n` +
                        `• Achievements: +${ach.luk}\n\n` +
                        'EFFECTS:\n' +
                        `• Umbral Ward: +0.30 Veil absorb per FIN (+${Math.round(stats.luk * 0.30)} from FIN).\n` +
                        `• Magpie’s Fang: scales hidden Matrix salvage speed & Rare odds vs. regional Lv ${equipmentLevel} baseline (faster scaling above baseline).\n` +
                        `• Flee Roll Bonus: +${fleeBonus} to 1d6 escape rolls (floor(FIN / 5), max +3; need 6+ to flee).`
                };
            })(),

            {
                label: "Q'tik HP", value: `${crew.qtik.hp}/${stats.qtikMaxHp}`, sub: `Regen: +${stats.regen}/exch`, accent: '#38bdf8',
                tooltip: `Q'TIK VITALITY (${crew.qtik.hp}/${stats.qtikMaxHp} HP)\n• Base (125 + 25 × Lv ${level}): ${125 + 25 * level} HP\n• Q'tik Vitality Gear: +${gearQtikHp} HP\n• Achievements: +${ach.qtikHp} HP\n\nEFFECTS:\n• Combat Regeneration: Restores +${stats.regen} HP at the end of every exchange (round(MaxHP / 100)).\n• Out-of-Combat Recovery: Automatically restores Q'tik to full HP on your next travel or room move.`
            },
            {
                label: 'Tansy Veil', value: `${crew.tansy.hp}/${stats.tansyMaxHp}`, sub: 'Backline Commander', accent: '#f9a8d4',
                tooltip: `TANSY VITALITY (${crew.tansy.hp}/${stats.tansyMaxHp} HP)\n• Base (35 + 15 × Lv ${level}): ${35 + 15 * level} HP\n• Tansy Vitality Gear: +${gearTansyHp} HP\n• Achievements: +${ach.tansyHp} HP\n\nEFFECTS:\n• Backline HP pool against enemy Skirmishers and Sweeping Cleave splash (10% of MaxHP = ${Math.ceil(stats.tansyMaxHp * 0.1)} dmg).`
            },
            {
                label: 'Summons', value: `${crew.weasels.active + shadows.slots}/${maxSlots}`, sub: `Weasels: ${crew.weasels.active} · Pierce: ${vitalsPierce}`, accent: '#c084fc',
                tooltip: `SHADOW SUMMONS (${crew.weasels.active + shadows.slots}/${maxSlots} Slots)\n• Max Slots (3 + floor(Lv ${level} / 2)): ${maxSlots}\n• Loose Shadow-Weasels: ${crew.weasels.active} (+${weaselAtk} ATK; doubled to +${weaselAtk * 2} with Vitals)\n• Active Fused Shadows: ${shadows.slots} slots used\n\nEFFECTS:\n• Vitals Armor Pierce: Pierces up to ${vitalsPierce} enemy DEF on rolls 2–6 (floor(active slots / 2)).\n• Swarm Momentum: Reforms up to ${momentumQuota} missing loose weasel(s) after every full 3-exchange turn.`
            }
        ];

        function makeSilhouetteCell(accentColor) {
            const cell = el('div', { className: 'aethermoor-doll-spacer' });
            cell.innerHTML = `<svg viewBox="0 0 40 50" width="34" height="42" fill="none" stroke="${accentColor}" stroke-width="1.5"><circle cx="20" cy="11" r="6"/><path d="M9 44 C9 27 31 27 31 44"/></svg>`;
            return cell;
        }

        function makeSlotBox(owner, slot) {
            const raw = gear[owner]?.[slot];
            const stat = Number(raw?.stat ?? raw?.rawStat ?? 0);
            const filled = Boolean(raw && stat > 0);
            const slotLabel = GEAR_SLOT_LABELS[slot] || slot;

            if (!filled) {
                const slotHints = {
                    tansy: {
                        weapon: 'Grants +2 ATK and +1 MaxHP per Stat',
                        gloves: 'Grants +1 ATK and +1 MaxHP per Stat',
                        chest: 'Grants +5 MaxHP and +1 FIN per Stat',
                        trousers: 'Grants +5 MaxHP and +1 FIN per Stat',
                        headgear: 'Grants +5 MaxHP per Stat (+1 FIN per 2 Stat)',
                        boots: 'Grants +1 FIN and +2 MaxHP per Stat',
                        neck: 'Keystone Trinket slot — commission at a Blacksmith with an Uncommon or better Aether Matrix',
                        ring1: 'Grants +1 FIN and +2 MaxHP per Stat',
                        ring2: 'Grants +1 FIN and +2 MaxHP per Stat'
                    },
                    qtik: {
                        ring1: 'Grants +2 DEF and +5 MaxHP per Stat',
                        ring2: 'Grants +2 DEF and +5 MaxHP per Stat',
                        amulet: 'Keystone Trinket slot — commission at a Blacksmith with an Uncommon or better Aether Matrix',
                        wristCuffs: 'Grants +2 DEF and +5 MaxHP per Stat'
                    }
                };

                const slotHint = slotHints[owner]?.[slot] ||
                    'Commission this slot at a Blacksmith';

                return el('div', {
                    className: 'aethermoor-doll-slot',
                    dataset: { empty: 'true', owner, slot },
                    title: `Empty ${slotLabel} Slot\n${slotHint}`
                },
                    el('div', { className: 'aethermoor-doll-slot-header' }, el('span', { text: slotLabel })),
                    el('div', { className: 'aethermoor-doll-slot-name', style: { color: '#6e7f91' }, text: 'Empty' }),
                    el('div', { className: 'aethermoor-doll-slot-bonus', style: { color: '#6e7f91' }, text: '—' })
                );
            }

            const rarityKey = String(raw.rarity || 'common').toLowerCase();
            const rarityColor = raw.rarityColor || LOOT_RARITY_INFO[rarityKey]?.color || '#ffffff';
        const parts = gearAllocationEntries({
            ...raw,
            stat
        }).map(entry => `+${entry.value} ${entry.label}`);

            let trinketTip = '';
            if (raw.trinket?.name) {
                trinketTip = `\nKeystone: ★ ${raw.trinket.name} — ${keystoneEffectText({ ...raw, stat }, stats, level, equipmentLevel)}`;
            }

            return el('div', {
                className: 'aethermoor-doll-slot',
                dataset: { empty: 'false', owner, slot },
                style: { borderLeft: `3px solid ${rarityColor}` },
                title: `${formatGearLabel({ ...raw, stat })}\nSlot: ${slotLabel} (${raw.rarity || 'Common'})\nBonus: ${parts.join(', ') || 'None'}${trinketTip}\nPawn Value: ${raw.sellValue ?? stat * 2}s`
            },

                el('div', { className: 'aethermoor-doll-slot-header' },
                    el('span', { text: slotLabel }),
                    el('span', { style: { color: '#9caab8' }, text: `S${stat}` })
                ),
                el('div', { className: 'aethermoor-doll-slot-name', style: { color: rarityColor }, text: raw.name || slotLabel }),
                el('div', { className: 'aethermoor-doll-slot-bonus', text: parts.join(' · ') || `Stat ${stat}` }),
                raw.trinket?.name ? el('div', { style: { color: '#ffd166', fontSize: '10px', marginTop: '2px' }, text: `★ ${raw.trinket.name}` }) : null
            );
        }

        const qtikAwakened = level >= QTIK_AWAKENING_LEVEL;
        const titanCore = el('div', {
            className: 'aethermoor-doll-slot',
            dataset: { passive: 'true' },
            title:
                "ELEMENTAL TITAN PHYSIOLOGY\n" +
                "Q'tik cannot wear standard human armor, weapons, or boots.\n" +
                "She equips 4 high-scaling accessory slots (Amulet, Wrist Cuffs, Ring 1, Ring 2) tuned for Bulwark (+2 DEF/Stat) or Vitality (+15 HP/Stat).\n\n" +
                (qtikAwakened
                    ? "FIRST AWAKENING (ACTIVE):\n• Stun: 2 charges per encounter\n• Bodyguard: Intercepts 1st Skirmisher 100% each exchange, splits extras 50/50"
                    : `FIRST AWAKENING (LV ${QTIK_AWAKENING_LEVEL}):\n• Stun: 2 charges per encounter\n• Bodyguard: Intercepts 1st Skirmisher 100% each exchange, splits extras 50/50`)
        },
            el('div', { className: 'aethermoor-doll-slot-header', text: 'Titan Core' }),
            el('div', { className: 'aethermoor-doll-slot-name', style: { color: '#38bdf8' }, text: 'Symbiote Frame' }),
            el('div', { className: 'aethermoor-doll-slot-bonus', text: '+25 HP & +1 DEF / Lv' }),
            el('div', {
                style: { color: qtikAwakened ? '#ffd166' : '#6e7f91', fontSize: '10px', marginTop: '2px' },
                text: qtikAwakened ? '★ First Awakening' : `Awakens Lv ${QTIK_AWAKENING_LEVEL}`
            })
        );

        function makeGearRoster(owner, slots) {
            const ownerGear = gear[owner] || {};
            const filled = slots.filter(slot => {
                const item = ownerGear[slot];
                return gearItemStat(item) > 0;
            }).length;

            const rows = slots.map(slot => {
                const item = ownerGear[slot] || null;
                const stat = gearItemStat(item);
                const filled = stat > 0;
                const rarityColor = filled ? gearRarityColor(item) : '#6e7f91';
                const allocationText = filled
                    ? gearAllocationText({ ...item, owner, slot })
                    : 'Empty slot';

                const itemName = filled
                    ? (item.name || formatGearLabel({ ...item, stat }))
                    : 'Empty';

                const meta = filled
                    ? [
                        `S${stat}`,
                        item.rarity || 'Common',
                        item.bound === true ? 'Bound' : 'Unbound'
                    ].join(' · ')
                    : 'No equipment';

                const trinket = filled && item.trinket?.name
                    ? el('div', {
                        className: 'aethermoor-gear-trinket',
                        text: `★ ${item.trinket.name}`
                    })
                    : null;

                const row = el('div', {
                    className: 'aethermoor-gear-row',
                    dataset: {
                        empty: String(!filled),
                        owner,
                        slot
                    },
                    style: {
                        borderLeft: `2px solid ${rarityColor}`,
                        paddingLeft: '7px'
                    },
                    title: filled
                        ? [
                            formatGearLabel({ ...item, stat }),
                            `${gearOwnerLabel(owner)} · ${gearDisplaySlot(slot)}`,
                            `${item.rarity || 'Common'} · Stat ${stat}`,
                            `Bonuses: ${allocationText}`,
                            item.trinket?.name
                                ? `Keystone: ${item.trinket.name} — ${keystoneEffectText({ ...item, stat }, stats, level, equipmentLevel)}`
                                : null,
                            `Pawn value: ${item.sellValue ?? stat * 2}s`
                        ].filter(Boolean).join('\n')
                        : `${gearOwnerLabel(owner)} · ${gearDisplaySlot(slot)}\nEmpty slot`
                },
                    el('div', {
                        className: 'aethermoor-gear-slot',
                        text: gearDisplaySlot(slot)
                    }),
                    el('div', { className: 'aethermoor-gear-item' },
                        el('div', {
                            className: 'aethermoor-gear-name',
                            style: { color: rarityColor },
                            text: itemName
                        }),
                        el('div', {
                            className: 'aethermoor-gear-meta',
                            text: meta
                        }),
                        trinket
                    ),
                    el('div', {
                        className: 'aethermoor-gear-bonuses',
                        text: allocationText
                    })
                );

                return row;
            });

            return el('section', {
                className: 'aethermoor-gear-roster',
                dataset: { owner }
            },
                el('div', { className: 'aethermoor-gear-roster-header' },
                    el('div', {
                        className: 'aethermoor-gear-roster-title',
                        text: `${gearOwnerLabel(owner).toUpperCase()} · EQUIPMENT`
                    }),
                    el('div', {
                        className: 'aethermoor-gear-roster-count',
                        text: `${filled}/${slots.length} equipped`
                    })
                ),
                ...rows
            );
        }

        const titleText =
            `System Log // Character Sheet · Level ${level} ` +
            `(${crew.xp}/${nextXp(level)} XP)`;

        let panel = existingPanel;
        let body;
        let close;
        if (panel) {
            panel.classList.add('aethermoor-charsheet-window');
            const titleNode = panel.querySelector('.aethermoor-shop-title');
            if (titleNode) titleNode.textContent = titleText;
            body = panel.querySelector('.aethermoor-charsheet-body');
            if (!body) {
                body = el('div', { className: 'aethermoor-charsheet-body' });
                panel.appendChild(body);
            }
            body.replaceChildren();
        } else {
            close = el('button', {
                type: 'button',
                className: 'aethermoor-panel-close',
                text: 'Close',
                onClick: () => {
                    panel.remove();
                    if (
                        aethermoorCharacterSheetViewKey?.metadata ===
                        getContext().chatMetadata
                    ) {
                        aethermoorCharacterSheetViewKey = null;
                    }
                }
            });

            const header = el('div', { className: 'aethermoor-shop-header' },
                el('b', { className: 'aethermoor-shop-title', text: titleText }),
                close
            );
            body = el('div', { className: 'aethermoor-charsheet-body' });
            panel = el('section', {
                id: 'aethermoor_charsheet_window',
                className: 'aethermoor-shop aethermoor-charsheet-window',
                attrs: { role: 'dialog', 'aria-label': 'Character Sheet, Paper Doll, and Bag Reserves' }
            }, header, body);
            document.body.appendChild(panel);
            attachAethermoorWindowGeometry(panel, header, AETHERMOOR_CHARSHEET_GEOMETRY_KEY);
        }

        const setSlotHighlight = (owner, slot, active) => {
            if (!owner || !slot) return;
            const node = panel.querySelector(
                `.aethermoor-gear-row[data-owner="${owner}"][data-slot="${slot}"]`
            );
            if (!node) return;
            node.style.background = active ? '#302915' : '';
            node.style.outline = active ? '1px solid #ffd166' : '';
        };

        const bagScroll = el('div', {
            className: 'aethermoor-charsheet-bag-scroll'
        });

        const bagFilterOwner = el('select', {
            className: 'text_pole',
            ariaLabel: 'Filter Bag Reserves by owner'
        },
            el('option', { value: 'all', text: 'All owners' }),
            el('option', { value: 'tansy', text: 'Tansy' }),
            el('option', { value: 'qtik', text: "Q'tik" }),
            el('option', { value: 'off_class', text: 'Off-class' }),
            el('option', { value: 'keystone', text: 'Keystone trinkets' })
        );

        const bagSort = el('select', {
            className: 'text_pole',
            ariaLabel: 'Sort Bag Reserves'
        },
            el('option', { value: 'acquired', text: 'Sort: Acquisition order' }),
            el('option', { value: 'slot', text: 'Sort: Equipment slot' }),
            el('option', { value: 'rarity', text: 'Sort: Rarity' }),
            el('option', { value: 'stat', text: 'Sort: Stat' })
        );
        const bagPreferencesKey = 'aethermoorBagPreferences';
        let preferences = {};
        try {
            preferences = JSON.parse(
                localStorage.getItem(bagPreferencesKey) || '{}'
            ) || {};
        } catch (_) {}

        const restoreChoice = (select, value) => {
            if ([...select.options].some(option => option.value === value)) {
                select.value = value;
            }
        };

        restoreChoice(bagFilterOwner, panel.dataset.bagOwner || preferences.owner);
        restoreChoice(bagSort, panel.dataset.bagSort || preferences.sort);

        function rememberBagPreferences() {
            panel.dataset.bagOwner = bagFilterOwner.value;
            panel.dataset.bagSort = bagSort.value;
            try {
                localStorage.setItem(bagPreferencesKey, JSON.stringify({
                    owner: bagFilterOwner.value,
                    sort: bagSort.value
                }));
            } catch (_) {}
        }

        bagFilterOwner.addEventListener('change', rememberBagPreferences);
        bagSort.addEventListener('change', rememberBagPreferences);

        const bagControls = el('div', {
            className: 'aethermoor-bag-controls'
        }, bagFilterOwner, bagSort);

        const bagSection = el('section', {
            className: 'aethermoor-charsheet-bag'
        },
            el('h3', { text: `BAG RESERVES · ${bag.length}` }),
            bagControls,
            bagScroll
        );

        if (bag.length === 0) {
            bagControls.hidden = true;
            bagScroll.appendChild(el('div', {
                className: 'aethermoor-charsheet-bag-empty',
                text: 'Bag Reserves is empty.'
            }));
        } else {
            const bagGrid = el('div', {
                className: 'aethermoor-bag-grid'
            });
            const bagCards = [];

            for (const [index, item] of bag.entries()) {
                const equippable = Boolean(
                    item.owner && item.slot && item.classRestricted !== true &&
                    ['tansy', 'qtik'].includes(item.owner)
                );
                const isRing = item.slot === 'ring1' || item.slot === 'ring2';
                const r1Filled = equippable && isRing && Number(gear[item.owner]?.ring1?.stat) > 0;
                const r2Filled = equippable && isRing && Number(gear[item.owner]?.ring2?.stat) > 0;
                const dualRing = r1Filled && r2Filled;
                const rawStat = Number(item.rawStat ?? item.stat ?? 0);
                const rarityKey = String(item.rarity || 'common').toLowerCase();
                const rarityColor = item.rarityColor || LOOT_RARITY_INFO[rarityKey]?.color || '#ffffff';
                const pawnValue = item.sellValue ?? rawStat * 2;

                const headerLeft = equippable
                    ? `${item.owner === 'qtik' ? "Q'tik" : 'Tansy'} · ${isRing ? 'Ring' : (GEAR_SLOT_LABELS[item.slot] || item.slot)}`
                    : item.slot === 'skill_tome'
                        ? 'Skill Tome'
                        : (gearSlotLabel(item) || 'Gear');

                const headerRight =
                    `${rawStat > 0 ? `S${rawStat} · ` : ''}` +
                    `${item.bound ? 'Bound' : 'Unbound'}`;

                const isKeystone = Boolean(item.trinket?.id);
                const allocationText = gearAllocationText(item);
                const itemKind = isKeystone
                    ? '★ KEYSTONE TRINKET'
                    : item.tome?.skill
                        ? `${item.tome.category.toUpperCase()} · ${item.tome.proficiency.toUpperCase()}`
                        : item.classRestricted === true
                            ? 'OFF-CLASS'
                            : 'ORDINARY GEAR';

                const aetherNetEligible =

                    item.classRestricted === true &&
                    item.bound !== true &&
                    item.tradeStreamEligible !== false;
                const tooltipLines = [
                    formatGearLabel(item),
                    `${headerLeft} (${item.rarity || 'Common'}) · ${item.bound ? 'Bound' : 'Unbound'}`,
                    ...(item.trinket?.name ? [`★ ${item.trinket.name} — ${item.trinket.summary}`] : []),
                    `Pawn Value: ${pawnValue}s${aetherNetEligible ? ' · Aether-Net eligible' : ''}`
                ];

                const makeEquipButton = (label, targetSlot, title = null) => {
                    const combatLocked = state.encounter?.status === 'active';

                    const btn = el('button', {
                        type: 'button',
                        text: label,
                        disabled: combatLocked,
                        title: combatLocked
                            ? 'Equipment is locked during active combat.'
                            : title,
                        onMouseenter: () => setSlotHighlight(item.owner, targetSlot, true),
                        onMouseleave: () => setSlotHighlight(item.owner, targetSlot, false),
                        onFocus: () => setSlotHighlight(item.owner, targetSlot, true),
                        onBlur: () => setSlotHighlight(item.owner, targetSlot, false),
                        onClick: async () => {
                            setSlotHighlight(item.owner, targetSlot, false);
                            btn.disabled = true;
                            try {
                                const output = await runStoredMechanic({
                                    cases: [{
                                        name: `equip_inventory_item_${index}`,
                                        kind: 'gear',
                                        action: 'equip',
                                        inventoryGuard: snapshot.inventoryGuard,
                                        itemIndex: index,
                                        ...(targetSlot ? { targetSlot } : {})
                                    }]
                                });
                                assert(
                                    output?.ok === true && output.results?.[0]?.ok !== false,
                                    output?.results?.[0]?.error || 'Could not equip item'
                                );
                                toastr.info('Gear equipped.', 'Aethermoor');
                                await openAethermoorCharacterSheetWindow(true);
                                const updated = getContext().chatMetadata?.[AETHERMOOR_METADATA_KEY]?.state;
                                if (updated) updateAethermoorStatusStrip(updated);
                                if (aethermoorPanelOpen && aethermoorActiveTab === 'inventory') {
                                    renderAethermoorTab('inventory');
                                }
                            } catch (error) {
                                btn.disabled = false;
                                toastr.error(error instanceof Error ? error.message : String(error), 'Aethermoor');
                            }
                        }
                    });
                    return btn;
                };

                const footer = el('div', { className: 'aethermoor-bag-card-foot' });
                let cardHoverSlot = null;

                if (dualRing) {
                    const d1 = inventorySlotDiff(gear, item, 'ring1');
                    const d2 = inventorySlotDiff(gear, item, 'ring2');
                    const r1Name = gear[item.owner].ring1?.name || 'Ring 1';
                    const r2Name = gear[item.owner].ring2?.name || 'Ring 2';

                    footer.append(
                        el('div', {
                            className: 'aethermoor-bag-card-row',
                            onMouseenter: () => setSlotHighlight(item.owner, 'ring1', true),
                            onMouseleave: () => setSlotHighlight(item.owner, 'ring1', false)
                        },
                            makeGearDiff(d1, 'R1: '),
                            makeEquipButton('Equip R1', 'ring1', `Replace Ring 1 (${r1Name})`)
                        ),
                        el('div', {
                            className: 'aethermoor-bag-card-row',
                            onMouseenter: () => setSlotHighlight(item.owner, 'ring2', true),
                            onMouseleave: () => setSlotHighlight(item.owner, 'ring2', false)
                        },
                            makeGearDiff(d2, 'R2: '),
                            makeEquipButton('Equip R2', 'ring2', `Replace Ring 2 (${r2Name})`)
                        )
                    );
                } else if (equippable) {
                    const targetSlot = isRing ? (!r1Filled ? 'ring1' : 'ring2') : item.slot;
                    const diff = inventorySlotDiff(gear, item, targetSlot);
                    cardHoverSlot = targetSlot;

                    footer.appendChild(
                        el('div', { className: 'aethermoor-bag-card-row' },
                            makeGearDiff(diff),
                            isRing
                                ? makeEquipButton('Equip', targetSlot, `Equip in empty ${targetSlot === 'ring1' ? 'Ring 1' : 'Ring 2'} slot`)
                                : makeEquipButton('Equip', targetSlot)
                        )
                    );
                } else {
                    footer.appendChild(
                        el('div', { className: 'aethermoor-bag-card-row' },
                            el('span', {
                                className: 'aethermoor-bag-card-diff aethermoor-inventory-neutral',
                                text: `Pawn ${pawnValue}s${aetherNetEligible ? ' · Aether-Net' : ''}`
                            })
                        )
                    );
                }

                const card = el('div', {
                    className: 'aethermoor-bag-card',
                    dataset: {
                        owner: item.owner || 'off_class',
                        keystone: String(isKeystone),
                        slot: item.slot || '',
                        rarity: rarityKey,
                        stat: String(rawStat)
                    },
                    style: {
                        borderLeft: `3px solid ${isKeystone ? '#7c3aed' : rarityColor}`
                    },
                    title: tooltipLines.join('\n'),
                    ...(cardHoverSlot
                        ? {
                            onMouseenter: () => setSlotHighlight(item.owner, cardHoverSlot, true),
                            onMouseleave: () => setSlotHighlight(item.owner, cardHoverSlot, false)
                        }
                        : {})
                },
                    el('div', {
                        className: 'aethermoor-bag-card-head'
                    },
                        el('span', { text: headerLeft }),
                        el('span', {
                            className: 'aethermoor-bag-card-meta',
                            text: headerRight
                        })
                    ),
                    el('div', {
                        className: 'aethermoor-bag-card-kind',
                        text: itemKind
                    }),
                    el('div', {
                        className: `aethermoor-bag-card-name ${rarityClass(item)}`,
                        text: item.name || formatGearLabel(item)
                    }),
                    allocationText
                        ? el('div', {
                            className: 'aethermoor-bag-card-allocation',
                            text: allocationText
                        })
                        : null,
                    isKeystone && equippable
                        ? makeKeystoneComparison(crew, item, stats, equipmentLevel)
                        : null,
                    footer
                );

                bagCards.push(card);
                bagGrid.appendChild(card);
            }

            const rarityOrder = {
                common: 1,
                uncommon: 2,
                rare: 3,
                epic: 4,
                legendary: 5
            };

            function refreshBagCards() {
                const ownerFilter = bagFilterOwner.value;
                const sortMode = bagSort.value;

                const visible = bagCards.filter(card => {
                    const owner = card.dataset.owner;
                    const isKeystone = card.dataset.keystone === 'true';

                    if (ownerFilter === 'keystone') return isKeystone;
                    if (ownerFilter === 'off_class') return owner === 'off_class';
                    if (ownerFilter === 'all') return true;

                    return owner === ownerFilter;
                });

                visible.sort((a, b) => {
                    if (sortMode === 'slot') {
                        return a.dataset.slot.localeCompare(b.dataset.slot);
                    }

                    if (sortMode === 'rarity') {
                        return (
                            (rarityOrder[b.dataset.rarity] || 0) -
                            (rarityOrder[a.dataset.rarity] || 0)
                        );
                    }

                    if (sortMode === 'stat') {
                        return Number(b.dataset.stat || 0) -
                            Number(a.dataset.stat || 0);
                    }
                    return 0;

                });

                bagGrid.replaceChildren(...visible);

                if (visible.length === 0) {
                    bagGrid.appendChild(el('div', {
                        className: 'aethermoor-bag-empty-filter',
                        text: 'No items match this filter.'
                    }));
                }
            }

            bagFilterOwner.addEventListener('change', refreshBagCards);
            bagSort.addEventListener('change', refreshBagCards);

            bagScroll.appendChild(bagGrid);
            refreshBagCards();
        }

        const topSection = el(
            'div',
            { className: 'aethermoor-charsheet-top' },

            el(
                'div',
                { className: 'aethermoor-charsheet-stats' },
                statCards.map(c => el(
                    'div',
                    {
                        className: 'aethermoor-charsheet-stat',
                        style: { borderLeftColor: c.accent },
                        title: c.tooltip
                    },
                    el(
                        'div',
                        { className: 'aethermoor-charsheet-stat-top' },
                        el('span', {
                            className: 'aethermoor-charsheet-stat-label',
                            text: c.label
                        }),
                        el('span', {
                            className: 'aethermoor-charsheet-stat-value',
                            text: c.value
                        })
                    ),
                    el('div', {
                        className: 'aethermoor-charsheet-stat-sub',
                        text: c.sub
                    })
                ))
            ),

            el(
                'div',
                { className: 'aethermoor-crew-rosters' },
                makeGearRoster('tansy', TANSY_SLOTS),
                makeGearRoster('qtik', QTIK_SLOTS)
            )
        );
        const fleeChance = ((1 + fleeBonus) / 6 * 100).toFixed(1);
        const tansyKeystone = equippedTrinket(crew, 'tansy');
        const qtikKeystone = equippedTrinket(crew, 'qtik');
        const tansyPower = trinketBudget(tansyKeystone, stats.luk);
        const magpieProfile = tansyKeystone?.trinket?.id === 'magpie_fang'
            ? magpieSalvageProfile(tansyKeystone, stats.luk, equipmentLevel)
            : null;
        const regionalBaselineFin = magpieSalvageProfile(null, stats.luk, equipmentLevel).baselineFin;
        const thornsPower = qtikKeystone
            ? Math.max(2, Math.round(
                gearItemStat(qtikKeystone) * 1.5 + stats.def * 0.5
            ))
            : 0;

        const inspections = [
            {
                id: 'attack',
                title: 'Crew Attack',
                value: stats.atk,
                summary: 'Determines the strength of the crew’s combined attacks.',
                sources: [
                    ['Innate', baseAtk],
                    ['Loose Shadow-Weasels', weaselAtk],
                    ['Active Shadows', shadows.attack],
                    ['Equipment', gearAtk],
                    ['Achievements', ach.atk]
                ],
                effects: [
                    'Physical damage is reduced by enemy defenses.',
                    `Ice Melee adds ${fireBonus} Frost damage per exchange at current strength.`,
                    'Attack-reducing afflictions do not weaken the Frost bonus.'
                ]
            },
            {
                id: 'defense',
                title: 'Frontline Defense',
                value: stats.def,
                summary: 'Reduces the force of enemy attacks against Q’tik’s frontline.',
                sources: [
                    ['Innate', level],
                    ['Equipment', gearDef],
                    ['Achievements', ach.def]
                ],
                effects: [
                    `Bodyguard adds ${bodyguardDef} DEF and reduces Base Bleed by 1.`,
                    'Ordinary frontline hits retain a minimum Base Bleed of 1.',
                    'Armor Sunder and Hex reduce effective defenses.',
                    ...(qtikKeystone?.trinket.id === 'thorns_ward'
                        ? [`Thorns Ward reflects ${thornsPower} damage at normal defense. Its strength changes with effective DEF.`]
                        : [])
                ]
            },
            {
                id: 'finesse',
                title: 'Finesse',
                value: stats.luk,
                summary: 'Improves Tansy’s Keystone powers and the crew’s escape chances.',
                sources: [
                    ['Innate', Math.floor(level / 2)],
                    ['Equipment', gearLuk],
                    ['Achievements', ach.luk]
                ],
                effects: [
                    `Umbral Ward contribution: +0.30 Veil absorb per FIN (+${Math.round(stats.luk * 0.30)} from current FIN).`,
                    `Magpie’s Fang reference: regional Lv ${equipmentLevel} baseline is ${regionalBaselineFin} FIN (investing above baseline accelerates salvage & Rare odds).`,
                    `Escape chance: ${fleeChance}%.`,
                    ...(magpieProfile
                        ? [`Magpie’s Fang: +${magpieProfile.packRate.toFixed(1)}% hidden Matrix salvage per Pack (2× Elite, 3× Boss), ${magpieProfile.rareChance}% Rare / ${100 - magpieProfile.rareChance}% Uncommon on payout while Tansy stands.`]
                        : []),
                    ...(tansyKeystone?.trinket.id === 'umbral_ward'
                        ? [`Umbral Ward: absorbs up to ${tansyPower} damage once per turn at the cost of one loose Shadow-Weasel.`]
                        : [])
                ]
            },
            {
                id: 'qtik_hp',
                title: 'Q’tik · Vitality',
                value: `${crew.qtik.hp}/${stats.qtikMaxHp} HP`,
                summary: 'Q’tik’s physical endurance and natural regeneration.',
                sources: [
                    ['Innate', 125 + 25 * level],
                    ['Equipment', gearQtikHp],
                    ['Achievements', ach.qtikHp]
                ],
                effects: [
                    `Natural regeneration: ${stats.regen} HP per exchange before afflictions.`,
                    'Necrotic corruption can suppress regeneration and turn it into internal damage.',
                    'Movement outside combat restores Q’tik to full health.'
                ]
            },
            {
                id: 'veil',
                title: 'Tansy · Shadow-Veil',
                value: `${crew.tansy.hp}/${stats.tansyMaxHp}`,
                summary: 'A protective veil that absorbs damage directed at Tansy. At zero, the veil shatters and Tansy falls.',
                sources: [
                    ['Innate', 35 + 15 * level],
                    ['Equipment', gearTansyHp],
                    ['Achievements', ach.tansyHp]
                ],
                effects: [
                    'The Veil does not regenerate through ordinary travel.',
                    'Potions, lodging and Shadow-Mender healing can restore it.',
                    `A standard Sweeping Cleave threatens ${Math.ceil(stats.tansyMaxHp * 0.1)} Veil damage per successful response.`,
                    'Bodyguard completely intercepts Sweeping Cleave splash.'
                ]
            },
            {
                id: 'summons',
                title: 'Shadow Summons',
                value: `${crew.weasels.active + shadows.slots}/${maxSlots} slots`,
                summary: 'Tansy commands a shared pool of summon slots for loose Shadow-Weasels and fused Shadows.',
                sources: [],
                effects: [
                    `Loose Shadow-Weasels: ${crew.weasels.active} contributing ${weaselAtk} ATK.`,
                    `Fused Shadows occupy ${shadows.slots} slots and contribute ${shadows.attack} ATK.`,
                    `Vitals can pierce up to ${vitalsPierce} enemy DEF.`,
                    `Swarm Momentum restores up to ${momentumQuota} missing loose summons after a full turn while both companions and an enemy survive.`,
                    level >= SHADOW_UNLOCK_LEVEL
                        ? 'Each fused Shadow occupies three summon slots.'
                        : `Shadow fusion unlocks at Level ${SHADOW_UNLOCK_LEVEL}.`
                ]
            }
        ];

        const inspectionHost = el('div', {
            style: { marginBottom: '8px' }
        });

        const statButtons = [...topSection.querySelectorAll(
            '.aethermoor-charsheet-stat'
        )];

        function showInspection(entry) {
            inspectionHost.replaceChildren();
            panel.dataset.inspectedStat = entry?.id || '';

            statButtons.forEach((button, index) => {
                const selected = inspections[index]?.id === entry?.id;
                button.setAttribute('aria-expanded', String(selected));
                button.style.outline = selected ? '1px solid #4da6ff' : '';
            });

            if (!entry) return;

            const lines = [
                entry.summary,
                ...(entry.sources.length ? ['', 'BREAKDOWN'] : []),
                ...entry.sources.map(([label, value]) =>
                    `${label}: +${value}`
                ),
                '',
                'CURRENT EFFECTS',
                ...entry.effects.map(effect => `• ${effect}`)
            ];

            const section = makeAethermoorSection(
                `${entry.title.toUpperCase()} · ${entry.value}`,
                lines.join('\n'),
                'world'
            );

            const copy = makeAethermoorAction('Copy for Chat', 'world', async () => {
                try {
                    const html =
                        '<div style="background:#12161c;color:#d0d7de;border:1px solid #2b3542;border-left:3px solid #4da6ff;padding:10px;font:12px/1.5 Segoe UI,sans-serif;max-width:560px;">' +
                        '<b style="color:#4da6ff;">SYSTEM LOG // ATTRIBUTE INSPECTION</b><br>' +
                        `<b style="color:#ffffff;">${escapeSystemLogHtml(entry.title)} · ${escapeSystemLogHtml(String(entry.value))}</b><br><br>` +
                        lines.map(line => escapeSystemLogHtml(line)).join('<br>') +
                        '</div>';
                    await copyTextToClipboard(html);
                    toastr.info('Attribute inspection copied for chat.', 'Aethermoor');
                } catch (error) {
                    toastr.error(error.message || String(error), 'Aethermoor');
                }
            });

            section.appendChild(el('div', {
                className: 'aethermoor-action-row'
            },
                copy,
                makeAethermoorAction('Close', 'world', () => showInspection(null))
            ));

            inspectionHost.appendChild(section);
        }

        statButtons.forEach((button, index) => {
            const entry = inspections[index];
            if (!entry) return;

            button.title = entry.summary;
            button.tabIndex = 0;
            button.setAttribute('role', 'button');
            button.setAttribute('aria-expanded', 'false');
            button.style.cursor = 'pointer';

            const toggle = () => showInspection(
                panel.dataset.inspectedStat === entry.id ? null : entry
            );

            button.addEventListener('click', toggle);
            button.addEventListener('keydown', event => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    toggle();
                }
            });
        });

        topSection.querySelector('.aethermoor-charsheet-stats')
            .insertAdjacentElement('afterend', inspectionHost);

        const previousInspection = inspections.find(
            entry => entry.id === panel.dataset.inspectedStat
        );
        if (previousInspection) showInspection(previousInspection);

        const abilityDescriptions = combatAbilityDescriptions(state);
        const abilityDrawer = el('details', {
            className: 'aethermoor-knowledge',
            open: panel.dataset.abilitiesOpen === 'true',
            onToggle: event => {
                if (event.currentTarget.isConnected) {
                    panel.dataset.abilitiesOpen = String(event.currentTarget.open);
                }
            }
        }, el('summary', {
            className: 'aethermoor-ui-heading',
            text: 'CREW ABILITIES'
        }));

        const crewAbilityGroups = [];

        const copyAllAbilities = makeAethermoorAction(
            'Copy All Abilities for Chat',
            'world',
            async () => {
                try {
                    const groupsHtml = crewAbilityGroups.map(group => {
                        const color = group.owner === 'qtik'
                            ? '#38bdf8'
                            : '#c084fc';

                        const rows = group.abilities.map(ability => {
                            const abilityColor = ability.label.startsWith('★')
                                ? '#ffd166'
                                : '#ffffff';

                            return `<div style="padding:7px 0;border-top:1px solid #26303c;">` +
                                `<b style="color:${abilityColor};">${escapeSystemLogHtml(ability.label)}</b>` +
                                `<div style="color:#bdc9d7;margin-top:2px;">${escapeSystemLogHtml(ability.description)}</div>` +
                                '</div>';
                        }).join('');

                        return `<div style="margin-top:12px;">` +
                            `<b style="color:${color};font-size:13px;">${escapeSystemLogHtml(group.label.toUpperCase())}</b>` +
                            rows + '</div>';
                    }).join('');

                    const html =
                        '<div style="background:#12161c;color:#d0d7de;border:1px solid #2b3542;border-left:3px solid #c084fc;padding:10px;font:12px/1.5 Segoe UI,sans-serif;max-width:560px;">' +
                        '<b style="color:#c084fc;">SYSTEM LOG // CREW ABILITIES</b>' +
                        `<div style="color:#9caab8;">Level ${level} · Current equipment and formation</div>` +
                        groupsHtml +
                        '</div>';

                    await copyTextToClipboard(html);
                    toastr.info('All crew abilities copied for chat.', 'Aethermoor');
                } catch (error) {
                    toastr.error(error.message || String(error), 'Aethermoor');
                }
            }
        );

        copyAllAbilities.style.marginTop = '8px';
        abilityDrawer.appendChild(copyAllAbilities);

        for (const [owner, label, options] of [
            ['qtik', 'Q’tik', qtikCombatOptionsFor(state)],
            ['tansy', 'Tansy', tansyCombatOptionsFor(state)]
        ]) {

            const abilities = options.map(option => ({
                label: option.label,
                description: abilityDescriptions[owner][option.value]
            }));

            const keystone = equippedTrinket(crew, owner);
            if (keystone) {
                let description = keystone.trinket.summary;

                if (keystone.trinket.id === 'magpie_fang') {
                    description = keystoneEffectText(keystone, stats, level, equipmentLevel);
                } else if (keystone.trinket.id === 'umbral_ward') {
                    description = keystoneEffectText(keystone, stats, level, equipmentLevel);
                } else if (keystone.trinket.id === 'thorns_ward') {
                    description = `Once per turn, retaliates after Q’tik takes frontline damage. Reflects ${thornsPower} damage at normal defense. Bodyguard and defensive afflictions affect its strength.`;
                } else if (keystone.trinket.id === 'permafrost_seal') {
                    description = 'Grants a second Ice Patch charge and suppresses enemy attack spikes during its remaining exchanges.';
                }

                abilities.push({ label: `★ ${keystone.trinket.name}`, description });
            }

            const clipboardAbilities = [...abilities];

            if (owner === 'tansy' && shadowUiUnlocked(state)) {
                for (const shadow of crew.shadows?.deck || []) {
                    const tier = shadowTierFromLevel(shadow.sourceMobLevel);
                    const name = SHADOW_TYPE_LABELS[shadow.type] || shadow.type;
                    const count = crew.shadows.active?.find(
                        entry => entry.id === shadow.id
                    )?.count || 0;

                    clipboardAbilities.push({
                        label: `${name}${shadow.type === 'archer' ? '' : ` · Tier ${tier}`}`,
                        description: shadowSummaryText(shadow.type, tier) +
                            (count > 0 ? ` · Active ×${count}` : ' · Bound, inactive')
                    });
                }
            }

            crewAbilityGroups.push({
                owner,
                label,
                abilities: clipboardAbilities
            });

            abilityDrawer.appendChild(el('div', {
                className: 'aethermoor-ui-heading',
                style: {
                    marginTop: '12px',
                    color: owner === 'qtik' ? '#38bdf8' : '#c084fc'
                },
                text: label.toUpperCase()
            }));

            for (const ability of abilities) {
                const key = `${owner}:${ability.label}`;
                const copy = makeAethermoorAction('Copy for Chat', 'world', async () => {
                    try {
                        const html =
                            '<div style="background:#12161c;color:#d0d7de;border:1px solid #2b3542;border-left:3px solid #c084fc;padding:10px;font:12px/1.5 Segoe UI,sans-serif;max-width:560px;">' +
                            '<b style="color:#c084fc;">SYSTEM LOG // ABILITY INSPECTION</b><br>' +
                            `<b style="color:#ffffff;">${escapeSystemLogHtml(label)} · ${escapeSystemLogHtml(ability.label)}</b><br><br>` +
                            escapeSystemLogHtml(ability.description) +
                            '</div>';
                        await copyTextToClipboard(html);
                        toastr.info('Ability inspection copied for chat.', 'Aethermoor');
                    } catch (error) {
                        toastr.error(error.message || String(error), 'Aethermoor');
                    }
                });

                abilityDrawer.appendChild(el('details', {
                    className: 'aethermoor-knowledge-group',
                    open: panel.dataset.inspectedAbility === key,
                    onToggle: event => {
                        if (!event.currentTarget.isConnected) return;
                        if (event.currentTarget.open) {
                            panel.dataset.inspectedAbility = key;
                        } else if (panel.dataset.inspectedAbility === key) {
                            delete panel.dataset.inspectedAbility;
                        }
                    }
                },
                    el('summary', { text: ability.label }),
                    el('div', {
                        className: 'aethermoor-ui-text',
                        text: ability.description
                    }),
                    el('div', {
                        className: 'aethermoor-action-row',
                        style: { marginTop: '6px' }
                    }, copy)
                ));
            }
        }

        inspectionHost.insertAdjacentElement('afterend', abilityDrawer);

        /*
         * Consolidated permanent System privileges (Pass 4D). Derived
         * from earned achievement IDs on every render; never persisted.
         */
        const privilegeRows = achievementPrivilegeRows(crew);
        if (privilegeRows.length > 0) {
            abilityDrawer.insertAdjacentElement(
                'afterend',
                el('details', {
                    className: 'aethermoor-knowledge',
                    style: { borderLeftColor: '#ffd166' }
                },
                    el('summary', {
                        className: 'aethermoor-ui-heading',
                        text: `SYSTEM PRIVILEGES · ${privilegeRows.length}`
                    }),
                    ...privilegeRows.map(row => el('div', { className: 'aethermoor-inventory-item' },
                        el('div', { className: 'aethermoor-inventory-item-main' },
                            el('div', { className: 'aethermoor-inventory-gain', text: row.text }),
                            el('div', {
                                className: 'aethermoor-vendor-detail',
                                text: Number.isInteger(row.cap)
                                    ? `${row.label} · cumulative cap ${row.cap}` +
                                        (row.unit === 'percent' ? '%' : row.unit === 'percentage_points' ? ' points' : '')
                                    : 'Permanent Blacksmith finish'
                            })
                        )
                    ))
                )
            );
        }

        body.append(topSection, bagSection);

        if (inPlace) {
            body.scrollTop = savedBodyScrollTop;
            bagScroll.scrollTop = savedBagScrollTop;
        } else if (close) {
            close.focus();
        }
    }

  async function renderAetherNetTab(host) {
        const snapshot = await loadTabSnapshot(host, 'AETHER-NET', 'world');
        if (!snapshot) return;
        const state = snapshot.state;
        const settlement = freeZoneSettlement(state);

        host.replaceChildren();
        markCampaignViewRendered(snapshot);

        if (!settlement) {
            host.appendChild(
                makeAethermoorSection(
                    'AETHER-NET UNAVAILABLE',
                    'Reach a saved settlement and resolve travel or the nearby encounter before accessing the Aether-Net.',
                    'world'
                )
            );
            return;
        }

        const inventory = state.inventory || {};
        const listings = inventory.activeTradeListings || [];
        const bag = inventory.bagReserves || [];
        const history = inventory.tradeHistory || [];
        const listingCapacity = tradeListingCapacity(state.crew);
        const rarityClass = item => `aethermoor-rarity-${String(item?.rarity || 'common').toLowerCase()}`;
        const itemMetaText = item => [
            gearSlotLabel(item),
            `Pawn ${item.sellValue ?? ((item.rawStat || 0) * 2)}s`,
            item.tome?.skill
                ? `${item.tome.category} · ${item.tome.proficiency} · Market S10`
                : item.slot === 'skill_tome' ? 'Skill Tome (S=10)' : null
        ].filter(Boolean).join(' · ');

        const activeSection = makeAethermoorSection(
            `ACTIVE LISTINGS · ${listings.length}/${listingCapacity}`,
            listings.length
                ? 'Market rolls lock when posted. Settle when checking the board, or Withdraw back to Bag Reserves.'
                : 'No active listings. Post unbound gear from Bag Reserves below.',
            'world'
        );

        if (listings.length > 1) {
            const settleAll = makeAethermoorAction(`Settle All (${listings.length})`, 'world', async () => {
                settleAll.disabled = true;
                try {
                    const out = await runAethermoorPanelCase(host, 'aethernet', {
                        name: 'aethernet_settle_all', kind: 'trade', action: 'settle_all', inventoryGuard: snapshot.inventoryGuard
                    }, null);
                    const res = out?.results?.[0]?.result;
                    if (res) {
                        toastr.success(
                            res.silverGained > 0
                                ? `Settled ${res.soldCount} sale(s) for +${res.silverGained}s` +
                                    (res.unsoldCount ? ` (${res.unsoldCount} returned).` : '.')
                                : `${res.unsoldCount} listing(s) went unsold and returned to Bag Reserves.`,
                            'Aether-Net'
                        );
                    }
                } finally {
                    settleAll.disabled = false;
                }
            });
            activeSection.appendChild(settleAll);
        }

        listings.forEach((item, index) => {
            const settle = el('button', {
                type: 'button',
                text: 'Settle',
                onClick: async () => {
                    settle.disabled = true;
                    try {
                        const out = await runAethermoorPanelCase(host, 'aethernet', {
                            name: `aethernet_settle_${index}`, kind: 'trade', action: 'settle', listingIndex: index, inventoryGuard: snapshot.inventoryGuard
                        }, null);
                        const res = out?.results?.[0]?.result;
                        if (res) {
                            toastr.info(
                                res.status === 'sold'
                                    ? `Sold for +${res.silverGained}s (${TRADE_MARKET_LABELS[res.marketResult] || 'Sold'}).`
                                    : 'Unsold — returned to Bag Reserves.',
                                'Aether-Net'
                            );
                        }
                    } finally {
                        settle.disabled = false;
                    }
                }
            });

            const withdraw = el('button', {
                type: 'button',
                text: 'Withdraw',
                onClick: async () => {
                    withdraw.disabled = true;
                    try {
                        await runAethermoorPanelCase(host, 'aethernet', {
                            name: `aethernet_withdraw_${index}`, kind: 'trade', action: 'withdraw', listingIndex: index, inventoryGuard: snapshot.inventoryGuard
                        }, 'Listing withdrawn to Bag Reserves.');
                    } finally {
                        withdraw.disabled = false;
                    }
                }
            });

            activeSection.appendChild(
                el('div', { className: 'aethermoor-inventory-item' },
                    el('div', { className: 'aethermoor-inventory-item-main' },
                        el('div', { className: `aethermoor-vendor-name ${rarityClass(item)}`, text: formatGearLabel(item) }),
                        el('div', { className: 'aethermoor-vendor-detail', text: itemMetaText(item) })
                    ),
                    el('div', { className: 'aethermoor-inventory-item-actions' }, settle, withdraw)
                )
            );
        });
        host.appendChild(activeSection);

        const eligible = bag
            .map((item, index) => ({ item, index }))
            .filter(({ item }) =>
                item &&
                item.classRestricted === true &&
                item.bound !== true &&
                item.tradeStreamEligible !== false &&
                Number.isInteger(Number(item.tradeStat || item.rawStat)) &&
                Number(item.tradeStat || item.rawStat) > 0
            );

        const readySection = makeAethermoorSection(
            `READY TO LIST · ${eligible.length}`,
            eligible.length
                ? 'Off-class gear and skill tomes from Bag Reserves eligible for Aether-Net.'
                : 'No off-class gear or skill tomes ready to list.',
            'world'
        );

        const atCap = listings.length >= listingCapacity;

        for (const { item, index } of eligible) {
            const listBtn = el('button', {
                type: 'button',
                text: 'List',
                disabled: atCap,
                title: atCap
                    ? `Aether-Net cap reached (${listingCapacity}/${listingCapacity} active listings).`
                    : null,
                onClick: async () => {
                    listBtn.disabled = true;
                    try {
                        await runAethermoorPanelCase(host, 'aethernet', {
                            name: `aethernet_list_${index}`, kind: 'trade', action: 'list', itemIndex: index, inventoryGuard: snapshot.inventoryGuard
                        }, 'Item listed on Aether-Net.');
                    } finally {
                        listBtn.disabled = false;
                    }
                }
            });

            readySection.appendChild(
                el('div', { className: 'aethermoor-inventory-item' },
                    el('div', { className: 'aethermoor-inventory-item-main' },
                        el('div', { className: `aethermoor-vendor-name ${rarityClass(item)}`, text: formatGearLabel(item) }),
                        el('div', { className: 'aethermoor-vendor-detail', text: itemMetaText(item) })
                    ),
                    el('div', { className: 'aethermoor-inventory-item-actions' }, listBtn)
                )
            );
        }
        host.appendChild(readySection);

        const ledgerSection = makeAethermoorSection(
            'SALES LEDGER',
            `Lifetime Aether-Net Silver: ${Number(state.stats?.tradeSilver || 0)}s · Recorded Sales: ${history.length}`,
            'world'
        );

        if (history.length > 0) {
            ledgerSection.appendChild(
                el('details', { className: 'aethermoor-knowledge', style: { borderLeftColor: '#38bdf8' } },
                    el('summary', { className: 'aethermoor-ui-heading', text: `RECENT SALES · ${history.length}` }),
                    [...history].reverse().map(entry =>
                        el('div', { className: 'aethermoor-inventory-item' },
                            el('div', { className: 'aethermoor-inventory-item-main' },
                                el('div', {
                                    className: 'aethermoor-vendor-name',
                                    style: { color: entry.rarityColor || '#ffffff' },
                                    text: `${entry.name} · +${entry.proceeds}s`
                                }),
                                el('div', {
                                    className: 'aethermoor-vendor-detail',
                                    text: `${TRADE_MARKET_LABELS[entry.marketResult] || entry.marketResult}${entry.zone ? ` · z${entry.zone}` : ''}`
                                })
                            )
                        )
                    )
                )
            );
        }
        host.appendChild(ledgerSection);
    }

    async function renderShopsTab(host) {
        const snapshot = await loadTabSnapshot(host, 'SHOPS', 'world');
        if (!snapshot) return;

        const state = snapshot.state;
        const settlement = freeZoneSettlement(state);

        host.replaceChildren();
        markCampaignViewRendered(snapshot);

        if (!settlement) {
            host.appendChild(
                makeAethermoorSection(
                    'SHOPS UNAVAILABLE',
                    'Reach a saved settlement and resolve travel or the nearby encounter before opening shops.',
                    'world'
                )
            );
            return;
        }

        const discount = settlementRepDiscount(state, settlement);
        const smithDiscountPct = blacksmithDiscountPct(state.crew, discount.smithPct);
        const perks = [];
        if (discount.herbalistPct > 0) perks.push(`−${discount.herbalistPct}% Herbalist`);
        if (discount.innFlatOff > 0) perks.push(`−${discount.innFlatOff}s Inn (3s+)`);
        if (smithDiscountPct > 0) perks.push(`−${smithDiscountPct}% Blacksmith`);

        host.appendChild(
            makeAethermoorSection(
                `SHOPS · ${settlement.label}`,
                `Purse: ${state.crew.purse}s · Standing: ${discount.tier}` +
                    (perks.length > 0 ? ` (${perks.join(', ')})` : '') +
                    '\nOpening a shop is read-only. Clicking Confirm completes the exchange immediately.',
                'world'
            )
        );

        for (const [label, open] of [
            ['Blacksmith · Commission & Refit', openAethermoorShopWindow],
            ['Herbalist', openAethermoorHerbalistWindow],
            ['Inn Services', openAethermoorInnWindow]
        ]) {

            host.appendChild(
                makeAethermoorAction(`Open ${label}`, 'world', async () => {
                    try {
                        await open();
                    } catch (error) {
                        toastr.error(error instanceof Error ? error.message : String(error), 'Aethermoor');
                    }
                })
            );
        }
    }

    function nextChaseableAchievements(unlockedSet) {
        const seenChains = new Set();
        const list = [];
        for (const ach of AETHERMOOR_ACHIEVEMENTS) {
            if (unlockedSet.has(ach.id)) continue;
            if (ach.chain) {
                if (seenChains.has(ach.chain)) continue;
                seenChains.add(ach.chain);
            }
            list.push(ach);
        }
        return list;
    }

    function achievementProgressText(state, ach) {
        const stats = state.stats || {};
        const completedList = ensureQuestJournal(state).completed || [];
        const completedQuests = completedList.length;
        const completedSiteContracts = completedList.filter(
            q => q?.contractType === 'site'
        ).length;

        const investigatedRumors = Object.values(state.leads || {}).filter(
            lead => lead?.kind === 'rumor' && lead.status === 'investigated' && lead.testOnly !== true
        ).length;

        const tansyWorn = TANSY_SLOTS
            .map(slot => state.crew?.gear?.tansy?.[slot])
            .filter(item => item && Number(item.stat ?? item.rawStat) > 0);
        const qtikWorn = QTIK_SLOTS
            .map(slot => state.crew?.gear?.qtik?.[slot])
            .filter(item => item && Number(item.stat ?? item.rawStat) > 0);
        const allWorn = [...tansyWorn, ...qtikWorn];

        const rarityRank = item => ({
            common: 1,
            uncommon: 2,
            rare: 3,
            epic: 4,
            legendary: 5
        }[String(item?.rarity || 'common').toLowerCase()] || 1);

        const clearedRegionMaps = Object.values(state.world?.zones || {}).filter(z => {
            const n = Object.values(z?.regionMap?.nodes || {})
                .filter(entry => entry?.kind !== 'border');
            return n.length > 0 && n.every(entry => entry.explored === true);
        }).length;

        const landmarkCount = landmarkProgress(state);

        const shadowDeckRoles = new Set(
            (state.crew?.shadows?.deck || [])
                .map(entry => entry?.type)
                .filter(Boolean)
        ).size;

        const maxRefitZones = [
            ...allWorn,
            ...(state.inventory?.bagReserves || [])
        ].reduce(
            (max, item) => Math.max(
                max,
                Array.isArray(item?.refitZones) ? item.refitZones.length : 0
            ),
            0
        );

        const pairs = {
            kills_10: [stats.kills || 0, 10],
            kills_50: [stats.kills || 0, 50],
            kills_100: [stats.kills || 0, 100],
            elite_5: [stats.elites || 0, 5],
            boss_3: [stats.bosses || 0, 3],
            boss_5: [stats.bosses || 0, 5],
            zone_2: [stats.maxZoneReached || state.zone || 1, 2],
            zone_5: [stats.maxZoneReached || state.zone || 1, 5],
            zone_10: [stats.maxZoneReached || state.zone || 1, 10],
            cache_10: [stats.caches || 0, 10],
            cache_50: [stats.caches || 0, 50],
            cache_100: [stats.caches || 0, 100],
            chest_10: [stats.chests || 0, 10],
            chest_50: [stats.chests || 0, 50],
            chest_100: [stats.chests || 0, 100],
            instance_10: [(stats.enteredInstanceIds || []).length, 10],
            instance_50: [(stats.enteredInstanceIds || []).length, 50],
            instance_100: [(stats.enteredInstanceIds || []).length, 100],
            cartographer_3: [clearedRegionMaps, 3],
            cartographer_5: [clearedRegionMaps, 5],
            trail_sign_1: [landmarkCount, 1],
            trail_sign_10: [landmarkCount, 10],
            trail_sign_25: [landmarkCount, 25],
            rumor_10: [investigatedRumors, 10],
            rumor_50: [investigatedRumors, 50],
            rumor_100: [investigatedRumors, 100],
            rank_c: [completedSiteContracts, 3],
            quest_5: [completedQuests, 5],
            quest_20: [completedQuests, 20],
            full_kit_tansy: [tansyWorn.length, TANSY_SLOTS.length],
            full_kit_qtik: [qtikWorn.length, QTIK_SLOTS.length],
            full_kit_crew: [allWorn.length, TANSY_SLOTS.length + QTIK_SLOTS.length],
            all_uncommon_gear: [
                allWorn.filter(i => rarityRank(i) >= 2).length,
                TANSY_SLOTS.length + QTIK_SLOTS.length
            ],
            all_rare_gear: [
                allWorn.filter(i => rarityRank(i) >= 3).length,
                TANSY_SLOTS.length + QTIK_SLOTS.length
            ],
            all_epic_gear: [
                allWorn.filter(i => rarityRank(i) >= 4).length,
                TANSY_SLOTS.length + QTIK_SLOTS.length
            ],
            curio_broker: [stats.curiosSold || 0, 5],
            mob_silver_100: [stats.mobSilver || 0, 100],
            mob_silver_500: [stats.mobSilver || 0, 500],
            mob_silver_1000: [stats.mobSilver || 0, 1000],
            shop_silver_100: [stats.shopSilver || 0, 100],
            shop_silver_500: [stats.shopSilver || 0, 500],
            shop_silver_1000: [stats.shopSilver || 0, 1000],
            trade_silver_100: [stats.tradeSilver || 0, 100],
            trade_silver_500: [stats.tradeSilver || 0, 500],
            trade_silver_1000: [stats.tradeSilver || 0, 1000],
            shadow_choir: [shadowDeckRoles, 4],
            trinket_reliquary: [(stats.equippedTrinketIds || []).length, 4],
            trinket_collateral: [stats.magpieMatrices || 0, 3],

            // Pass 4B chain extensions and crafting/geography milestones.
            kills_250: [stats.kills || 0, 250],
            elite_10: [stats.elites || 0, 10],
            boss_10: [stats.bosses || 0, 10],
            zone_15: [stats.maxZoneReached || state.zone || 1, 15],
            rank_b: [completedSiteContracts, 6],
            cartographer_10: [clearedRegionMaps, 10],
            refit_far_traveled: [maxRefitZones, 3],
            commission_three_towns: [(stats.commissionSettlementIds || []).length, 3]
        };

        const levelMatch = /^level_(\d+)$/.exec(ach.id);
        const pair = levelMatch
            ? [state.crew?.level || 1, Number(levelMatch[1])]
            : pairs[ach.id];

        if (!pair) return null;
        const [current, target] = pair;
        return `${Math.min(Number(current) || 0, target)}/${target}`;
    }

    function achievementsChatTableHtml(state) {
        const unlockedSet = new Set(Array.isArray(state.crew?.achievements) ? state.crew.achievements : []);
    const chaseable = nextChaseableAchievements(unlockedSet);
    const totals = achievementBonuses(state.crew);
    const privilegeRows = achievementPrivilegeRows(state.crew);

        const rows = chaseable.map(ach => {
            const progress = achievementProgressText(state, ach);
            const reqText = progress ? `${ach.requirement} (${progress})` : ach.requirement;
            return `<tr>` +
                `<td style="padding:4px 6px; border-top:1px solid #1f2730; color:#ffffff; font-weight:700; white-space:nowrap;">${escapeSystemLogHtml(ach.title)}</td>` +
                `<td style="padding:4px 6px; border-top:1px solid #1f2730; color:#9caab8;">${escapeSystemLogHtml(reqText)}</td>` +
                `<td style="padding:4px 6px; border-top:1px solid #1f2730; color:#4ade80; white-space:nowrap;">${escapeSystemLogHtml(formatAchievementBonus(ach.bonus))}</td>` +
            `</tr>`;
        }).join('');

        const tableHtml = chaseable.length > 0
            ? `<table style="width:100%; border-collapse:collapse; margin-top:6px; font-size:11px;">` +
                `<thead><tr>` +
                    `<th style="text-align:left; padding:3px 6px; color:#ffd166; border-bottom:1px solid #2b3542;">Achievement</th>` +
                    `<th style="text-align:left; padding:3px 6px; color:#ffd166; border-bottom:1px solid #2b3542;">Requirement</th>` +
                    `<th style="text-align:left; padding:3px 6px; color:#ffd166; border-bottom:1px solid #2b3542;">Bonus</th>` +
                `</tr></thead><tbody>${rows}</tbody></table>`
            : `<div style="margin-top:6px; color:#4ade80;">All milestones unlocked!</div>`;

        return `<div style="background:#12161c; border:1px solid #2b3542; border-left:3px solid #ffd166; border-radius:2px; padding:8px 10px; font-family:'Segoe UI', Tahoma, sans-serif; font-size:11px; color:#d0d7de; line-height:1.4; max-width:560px;">` +
            `<div style="display:flex; justify-content:space-between; align-items:baseline; gap:8px; border-bottom:1px solid #1f2730; padding-bottom:4px; margin-bottom:4px;">` +
                `<b style="color:#ffd166; text-transform:uppercase; letter-spacing:0.6px;">System Log // Unearned Achievements</b>` +
                `<span style="color:#9caab8; white-space:nowrap;">Unlocked: <b style="color:#ffffff;">${unlockedSet.size}/${AETHERMOOR_ACHIEVEMENTS.length}</b></span>` +
            `</div>` +
            `<div style="color:#9caab8;"><b>Active Bonuses:</b> <span style="color:#4ade80;">${escapeSystemLogHtml(formatAchievementBonus(totals))}</span></div>` +
            (privilegeRows.length > 0
                ? `<div style="color:#9caab8;"><b>Permanent Privileges:</b> ` +
                    privilegeRows.map(row =>
                        `<span style="color:#4ade80;">${escapeSystemLogHtml(row.text)}</span>`
                    ).join(' · ') +
                    `</div>`
                : '') +

            tableHtml +
        `</div>`;
    }

    async function copyAethermoorAchievementsTable(state) {
        await copyTextToClipboard(achievementsChatTableHtml(state), 'Could not copy achievements table');
        toastr.info('Unearned achievements HTML table copied for chat.', 'Aethermoor');
    }

    function earnedAchievementsChatTableHtml(state) {
        const unlockedSet = new Set(Array.isArray(state.crew?.achievements) ? state.crew.achievements : []);
        const earned = AETHERMOOR_ACHIEVEMENTS.filter(ach => unlockedSet.has(ach.id));
        const totals = achievementBonuses(state.crew);
        const privilegeRows = achievementPrivilegeRows(state.crew);

        const rows = earned.map(ach =>
            `<tr>` +
                `<td style="padding:4px 6px; border-top:1px solid #1f2730; color:#ffd166; font-weight:700; white-space:nowrap;">${escapeSystemLogHtml(ach.title)}</td>` +
                `<td style="padding:4px 6px; border-top:1px solid #1f2730; color:#9caab8;">${escapeSystemLogHtml(ach.requirement)}</td>` +
                `<td style="padding:4px 6px; border-top:1px solid #1f2730; color:#4ade80; white-space:nowrap;">${escapeSystemLogHtml(formatAchievementBonus(ach.bonus))}</td>` +
            `</tr>`
        ).join('');

        const tableHtml = earned.length > 0
            ? `<table style="width:100%; border-collapse:collapse; margin-top:6px; font-size:11px;">` +
                `<thead><tr>` +
                    `<th style="text-align:left; padding:3px 6px; color:#ffd166; border-bottom:1px solid #2b3542;">Achievement</th>` +
                    `<th style="text-align:left; padding:3px 6px; color:#ffd166; border-bottom:1px solid #2b3542;">Requirement</th>` +
                    `<th style="text-align:left; padding:3px 6px; color:#ffd166; border-bottom:1px solid #2b3542;">Reward</th>` +
                `</tr></thead><tbody>${rows}</tbody></table>`
            : `<div style="margin-top:6px; color:#9caab8;">No achievements unlocked yet.</div>`;

        return `<div style="background:#12161c; border:1px solid #2b3542; border-left:3px solid #ffd166; border-radius:2px; padding:8px 10px; font-family:'Segoe UI', Tahoma, sans-serif; font-size:11px; color:#d0d7de; line-height:1.4; max-width:560px;">` +
            `<div style="display:flex; justify-content:space-between; align-items:baseline; gap:8px; border-bottom:1px solid #1f2730; padding-bottom:4px; margin-bottom:4px;">` +
                `<b style="color:#ffd166; text-transform:uppercase; letter-spacing:0.6px;">System Log // Earned Achievements</b>` +
                `<span style="color:#9caab8; white-space:nowrap;">Unlocked: <b style="color:#ffffff;">${earned.length}/${AETHERMOOR_ACHIEVEMENTS.length}</b></span>` +
            `</div>` +
            `<div style="color:#9caab8;"><b>Active Bonuses:</b> <span style="color:#4ade80;">${escapeSystemLogHtml(formatAchievementBonus(totals))}</span></div>` +
            (privilegeRows.length > 0
                ? `<div style="color:#9caab8;"><b>Permanent Privileges:</b> ` +
                    privilegeRows.map(row =>
                        `<span style="color:#4ade80;">${escapeSystemLogHtml(row.text)}</span>`
                    ).join(' · ') +
                    `</div>`
                : '') +
            tableHtml +
        `</div>`;
    }

    async function copyAethermoorEarnedAchievementsTable(state) {
        await copyTextToClipboard(earnedAchievementsChatTableHtml(state), 'Could not copy earned achievements table');
        toastr.info('Earned achievements HTML table copied for chat.', 'Aethermoor');
    }

    async function renderAchievementsTab(host) {
        const snapshot = await loadTabSnapshot(host, 'ACHIEVEMENTS', 'quest');
        if (!snapshot) return;
        const state = snapshot.state;
        host.replaceChildren();
        markCampaignViewRendered(snapshot);

        const unlockedSet = new Set(Array.isArray(state.crew?.achievements) ? state.crew.achievements : []);
        const earned = AETHERMOOR_ACHIEVEMENTS.filter(ach => unlockedSet.has(ach.id));
        const unearned = nextChaseableAchievements(unlockedSet);
        const totals = achievementBonuses(state.crew);
        const privilegeRows = achievementPrivilegeRows(state.crew);

        const privilegesDrawer = el('details', {
            className: 'aethermoor-knowledge',
            style: { borderLeftColor: '#4ade80' },
            open: privilegeRows.length > 0
        },
            el('summary', {
                className: 'aethermoor-ui-heading',
                text: `PERMANENT SYSTEM PRIVILEGES · ${privilegeRows.length}`
            }),
            ...(privilegeRows.length === 0
                ? [el('div', {
                    className: 'aethermoor-ui-text',
                    style: { marginTop: '6px' },
                    text: 'No permanent privileges earned yet. Achievements grant lasting System benefits beyond flat combat stats.'
                })]
                : privilegeRows.map(row => el('div', { className: 'aethermoor-inventory-item' },
                    el('div', { className: 'aethermoor-inventory-item-main' },
                        el('div', { className: 'aethermoor-inventory-gain', text: row.text }),
                        el('div', {
                            className: 'aethermoor-vendor-detail',
                            text: Number.isInteger(row.cap)
                                ? `${row.label} · cumulative cap ${row.cap}` +
                                    (row.unit === 'percent' ? '%' : row.unit === 'percentage_points' ? ' points' : '')
                                : 'Permanent Blacksmith finish'
                        })
                    )
                )))
        );

        const copyBtn = makeAethermoorAction('Copy Unearned Table for Chat', 'quest', () => {
            void copyAethermoorAchievementsTable(state).catch(error => {
                toastr.error(error instanceof Error ? error.message : String(error), 'Aethermoor');
            });
        });
        copyBtn.style.marginTop = '8px';
        copyBtn.title = 'Copies a styled HTML table of chaseable unearned achievements to paste into your reply when Tansy checks the tab.';

        const unearnedDrawer = el('details', {
            className: 'aethermoor-knowledge',
            style: { borderLeftColor: '#9caab8' },
            open: true
        },
            el('summary', { className: 'aethermoor-ui-heading', text: `UNEARNED (NEXT TIER) · ${unearned.length}` }),
            copyBtn,
            unearned.length === 0
                ? el('div', { className: 'aethermoor-ui-text', style: { marginTop: '6px' }, text: 'Every milestone has been unlocked!' })
                : unearned.map(ach => {
                    const progress = achievementProgressText(state, ach);
                    return el('div', { className: 'aethermoor-inventory-item' },
                        el('div', { className: 'aethermoor-inventory-item-main' },
                            el('div', { className: 'aethermoor-vendor-name', text: progress ? `${ach.title} · ${progress}` : ach.title }),
                            el('div', { className: 'aethermoor-vendor-detail', text: ach.requirement }),
                            el('div', { className: 'aethermoor-inventory-gain', text: formatAchievementBonus(ach.bonus) })
                        )
                    );
                })
        );

        const copyEarnedBtn = makeAethermoorAction('Copy Earned Table for Chat', 'quest', () => {
            void copyAethermoorEarnedAchievementsTable(state).catch(error => {
                toastr.error(error instanceof Error ? error.message : String(error), 'Aethermoor');
            });
        });
        copyEarnedBtn.style.marginTop = '8px';
        copyEarnedBtn.title = 'Copies a styled HTML table of earned achievements and permanent System privileges for chat.';

        const earnedDrawer = el('details', {
            className: 'aethermoor-knowledge',
            style: { borderLeftColor: '#ffd166' },
            open: false
        },
            el('summary', { className: 'aethermoor-ui-heading', text: `EARNED · ${earned.length}` }),
            ...(earned.length > 0 ? [copyEarnedBtn] : []),
            earned.length === 0
                ? el('div', { className: 'aethermoor-ui-text', style: { marginTop: '6px' }, text: 'No achievements unlocked yet.' })
                : earned.map(ach =>
                    el('div', { className: 'aethermoor-inventory-item' },
                        el('div', { className: 'aethermoor-inventory-item-main' },
                            el('div', { className: 'aethermoor-vendor-name', style: { color: '#ffd166' }, text: ach.title }),
                            el('div', { className: 'aethermoor-vendor-detail', style: { color: '#d0d7de' }, text: ach.requirement }),
                            el('div', { className: 'aethermoor-vendor-detail', style: { fontStyle: 'italic' }, text: ach.blurb }),
                            el('div', { className: 'aethermoor-inventory-gain', text: formatAchievementBonus(ach.bonus) })
                        )
                    )
                )
        );

        host.append(
            makeAethermoorSection(
                `ACHIEVEMENTS · ${earned.length}/${AETHERMOOR_ACHIEVEMENTS.length}`,
                `Active Bonuses: ${formatAchievementBonus(totals)}\n` +
                `Permanent System Privileges: ${privilegeRows.length}`,
                'quest'
            ),
            privilegesDrawer,
            unearnedDrawer,
            earnedDrawer
        );
    }


    function appendVictoryReceipt(host, receipt) {
        const lootLabel = entry => {
            if (!entry || typeof entry !== 'object') {
                return 'Unnamed item';
            }
            if (entry.kind === 'curio') {
                return entry.curio?.name || 'Unidentified Curio';
            }
            if (entry.kind === 'consumable') {
                return (entry.item || entry).name || 'Consumable';
            }
            if (entry.kind === 'silver') {
                return `${entry.silver} Silver (coin stash)`;
            }
            if (entry.kind === 'matrix') {
                return entry.name ||
                    matrixDisplayName(entry.matrix || entry, true);
            }
            return entry.name || 'Unnamed item';
        };

        const lines = [
            `+${receipt.xp} XP · +${receipt.silver}s`,
            ...(Array.isArray(receipt.keystoneSalvage) && receipt.keystoneSalvage.length > 0
                ? [
                    `Magpie's Fang salvage: ${receipt.keystoneSalvage
                        .map(matrix => matrixDisplayName(matrix, true))
                        .join(', ')} (included in loot below).`
                ]
                : []),

            ...(receipt.loot || []).map(entry =>
                `Loot: ${lootLabel(entry)}`
            ),

            ...(receipt.levelUps || []).map(change =>
                `Reached level ${change.level}.`
            ),
            ...(receipt.death
                ? [
                    `${receipt.death.fallen.join(' and ')} fell; ` +
                        `${receipt.death.xpLost} XP death penalty applied. ` +
                        'The fallen protagonist respawned after victory.'
                ]
                : [])
        ];

        if (!(receipt.loot || []).length) {
            lines.push('No additional treasure dropped.');
        }

        lines.push('', 'Fight recap is queued for your next GM reply.');

        host.appendChild(
            makeAethermoorSection(
                'VICTORY · REWARDS RECEIVED',
                lines.join('\n'),
                'combat'
            )
        );
    }

    function appendEncounterCard(host, state, originTab) {
        const encounter = state.encounter;

        if (encounter?.status === 'spotted') {
            const section = makeAethermoorSection(
                'ENCOUNTER SPOTTED',
                encounter.foes
                    .filter(foe => foe.hp > 0)
                    .map((foe, index) =>
                        `${combatFoeLabel(foe, index)} · ` +
                        `${foe.hp}/${foe.maxHp} HP`
                    )
                    .join('\n') +
                    '\nCombat has not begun.',
                'combat'
            );

            for (const [label, kind] of [
                ['Engage', 'engage'],
                ['Avoid', 'avoid']
            ]) {
                const button = makeAethermoorAction(
                    label,
                    'combat',
                    async () => {
                        button.disabled = true;

                        try {
                            const output = await runStoredMechanic({
                                cases: [{
                                    name: `${kind}_spotted_encounter`,
                                    kind
                                }]
                            });

                            assert(
                                output?.ok === true &&
                                output.results?.[0]?.ok !== false,
                                output?.results?.[0]?.error ||
                                    `Could not ${kind} encounter`
                            );

                            if (kind === 'engage') {
                                openAethermoorTab('combat');
                            } else {
                                renderAethermoorTab(originTab);
                            }
                        } catch (error) {
                            button.disabled = false;
                            toastr.error(
                                error instanceof Error
                                    ? error.message
                                    : String(error),
                                'Aethermoor'
                            );
                        }
                    }
                );

                section.appendChild(button);
            }

            host.appendChild(section);
        } else if (encounter?.status === 'active') {
            const section = makeAethermoorSection(
                'ENCOUNTER ACTIVE',
                encounter.foes
                    .filter(foe => foe.hp > 0)
                    .map((foe, index) =>
                        `${combatFoeLabel(foe, index)} · ` +
                        `${foe.hp}/${foe.maxHp} HP`
                    )
                    .join('\n') +
                    '\nCombat is in progress.',
                'combat'
            );

            section.appendChild(
                makeAethermoorAction(
                    'Fight!',
                    'combat',
                    () => openAethermoorTab('combat')
                )
            );

            host.appendChild(section);
        }
    }

    function appendActiveInstanceSection(host, state, blocked, previewInstanceId = null) {
        const isPreviewEnter = Boolean(previewInstanceId && state.activeInstanceId !== previewInstanceId);
        const instance = state.instances?.[previewInstanceId || state.activeInstanceId];
        if (!instance) {
            host.appendChild(
                makeAethermoorSection('INSTANCE', 'Saved active instance is unavailable.', 'world')
            );
            return;
        }

        if (state.encounter?.instanceId === instance.id) {
            appendEncounterCard(host, state, 'world');
        }

        const room = isPreviewEnter
            ? instance.rooms?.entrance
            : instance.rooms?.[instance.currentRoomId];
        if (!room) {
            host.appendChild(
                makeAethermoorSection('INSTANCE', 'Saved instance room is unavailable.', 'world')
            );
            return;
        }

        const known = new Set();
        for (const visited of Object.values(instance.rooms)) {
            if (!visited.visited) continue;
            known.add(visited.id);
            for (const exitId of visited.exits) known.add(exitId);
        }
        if (isPreviewEnter) {
            known.add(room.id);
            for (const exitId of room.exits || []) known.add(exitId);
        }

        const allRooms = Object.values(instance.rooms);
        const pos = {};
        allRooms.forEach((entry, index) => {
            pos[entry.id] = {
                x: Number.isFinite(entry.x) ? entry.x : 0,
                y: Number.isFinite(entry.y) ? entry.y : index
            };
        });

        const knownRooms = allRooms.filter(entry => known.has(entry.id));
        const xs = knownRooms.map(entry => pos[entry.id].x);
        const ys = knownRooms.map(entry => pos[entry.id].y);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);

        const step = 38;
        const pad = 22;
        const svgWidth = Math.max(120, (maxX - minX) * step + pad * 2);
        const svgHeight = Math.max(72, (maxY - minY) * step + pad * 2);
        const svgEl = (tag, attrs = {}, text = null) => {
            const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
            for (const [k, v] of Object.entries(attrs)) {
                if (v !== undefined && v !== null && v !== false) node.setAttribute(k, String(v));
            }
            if (text !== null) node.textContent = text;
            return node;
        };

        const svg = svgEl('svg', { viewBox: `0 0 ${svgWidth} ${svgHeight}`, width: svgWidth, height: svgHeight });
        Object.assign(svg.style, { display: 'block', maxWidth: '100%', height: 'auto', margin: '4px auto 2px' });

        const toPx = id => ({
            cx: pad + (pos[id].x - minX) * step + (svgWidth - ((maxX - minX) * step + pad * 2)) / 2,
            cy: pad + (pos[id].y - minY) * step + (svgHeight - ((maxY - minY) * step + pad * 2)) / 2
        });

        const checkRoomBlocked = targetRoom =>
            typeof isInstanceRoomBlocked === 'function'
                ? isInstanceRoomBlocked(instance, targetRoom)
                : (targetRoom?.requiresCleared || []).some(
                    reqId => instance.rooms[reqId]?.threatStatus !== 'cleared'
                );

        const drawnEdges = new Set();
        for (const entry of knownRooms) {
            for (const exitId of entry.exits || []) {
                if (!known.has(exitId)) continue;
                const edgeKey = [entry.id, exitId].sort().join('--');
                if (drawnEdges.has(edgeKey)) continue;
                drawnEdges.add(edgeKey);

                const p1 = toPx(entry.id);
                const p2 = toPx(exitId);
                const isBlocked =
                    checkRoomBlocked(instance.rooms[exitId]) ||
                    checkRoomBlocked(entry);

                svg.appendChild(svgEl('line', {
                    x1: p1.cx, y1: p1.cy, x2: p2.cx, y2: p2.cy,
                    stroke: isBlocked ? '#6e7f91' : '#3b4a5e',
                    'stroke-width': 2,
                    'stroke-dasharray': isBlocked ? '3 3' : null
                }));
            }
        }

        const activeQueuedRoomId =
            aethermoorQueuedMove?.metadata === getContext().chatMetadata &&
            aethermoorQueuedMove.parsed?.kind === 'instance' &&
            aethermoorQueuedMove.parsed.instanceId === instance.id &&
            aethermoorQueuedMove.parsed.action === 'move'
                ? aethermoorQueuedMove.parsed.roomId
                : null;
        for (const entry of knownRooms) {
            const { cx, cy } = toPx(entry.id);
            const isCurrent = entry.id === room.id;
            const isQueued = entry.id === activeQueuedRoomId;
            const unvisited = !entry.visited && !(isPreviewEnter && entry.id === room.id);
            const hasThreat = entry.threatStatus === 'unresolved';
            const hasChest = Boolean(entry.chest && !entry.chest.opened);
            const cleared = entry.threatStatus === 'cleared';
            const unmetAll = (entry.requiresCleared || []).filter(
                requiredId => instance.rooms[requiredId]?.threatStatus !== 'cleared'
            );
            const anyReqs = entry.requiresAnyCleared || [];
            const anyMet = anyReqs.length === 0 || anyReqs.some(
                requiredId => instance.rooms[requiredId]?.threatStatus === 'cleared'
            );
            const isSealed = checkRoomBlocked(entry);

            const requiresClimax =
                entry.id === 'boss_chamber' &&
                entry.requiresClimaxBinding === true &&
                entry.threatStatus !== 'cleared' &&
                !instance.bossBoundQuestId;

            const sealHint = requiresClimax
                ? 'Accept the regional Main Story climax first'
                : unmetAll.length > 0
                    ? (entry.id === 'boss_chamber'
                        ? `Defeat ${unmetAll.length} remaining ${unmetAll.length === 1 ? 'Elite' : 'Elites'} to unseal`
                        : `Clear ${unmetAll.length} required ${unmetAll.length === 1 ? 'threat' : 'threats'} first`)
                    : !anyMet
                        ? 'Clear an approach threat first'
                        : '';
            const path = !isCurrent && !blocked ? findInstancePath(instance, room.id, entry.id) : null;
            const canMoveHere = Boolean(path);

            const fill = isCurrent ? '#2d1b4e'
                : isQueued ? '#2a2312'
                : unvisited ? (isSealed ? '#261a12' : '#12161c')
                : hasThreat ? '#2b181c'
                : hasChest ? '#2a2312'
                : '#181d23';
            const stroke = isCurrent ? '#c084fc'
                : isQueued ? '#ffd166'
                : unvisited ? (isSealed ? '#d99b26' : '#6e7f91')
                : hasThreat ? '#ef4444'
                : hasChest ? '#ffd166'
                : cleared ? '#4ade80'
                : '#4da6ff';
            const glyph = unvisited ? (isSealed ? '⊗' : '?')
                : hasThreat ? '⚔'
                : hasChest ? '✦'
                : isCurrent ? '●'
                : cleared ? '✓'
                : '·';

            const group = svgEl('g', canMoveHere ? { class: 'aethermoor-map-node-clickable' } : {});
            if (canMoveHere) {
                group.append(
                    svgEl('circle', { cx, cy, r: 16, fill: 'transparent' }),
                    svgEl('circle', {
                        cx, cy, r: isQueued ? 14.5 : 13.5, fill: 'none',
                        stroke: isQueued ? '#ffd166' : '#4da6ff',
                        'stroke-opacity': isQueued ? 0.95 : 0.45,
                        'stroke-width': isQueued ? 2 : 1
                    })
                );
                group.addEventListener('click', () => copyAethermoorCommand(instanceCommand(instance.id, 'move', entry.id)));
            }

            const labelEl = svgEl('text', {
                x: cx, y: cy + 3.5, 'text-anchor': 'middle', fill: stroke,
                'font-size': 10, 'font-family': 'Consolas, monospace'
            }, glyph);
            labelEl.style.pointerEvents = 'none';

            const tactic = entry.threat?.tactic && entry.threat.tactic !== 'none'
                ? ` · ${packTacticDefinition(entry.threat.tactic).label}`
                : '';
            const nodeTitle = unvisited
                ? (isSealed ? 'Sealed passage' : 'Unexplored passage')
                : entry.id === 'entrance'
                    ? 'Entrance'
                    : entry.id === 'boss_chamber'
                        ? 'Boss Chamber'
                        : 'Chamber';
            const statusText = unvisited
                ? (isSealed ? 'Sealed' : 'Unexplored')
                : hasThreat ? `Threat unresolved${tactic}`
                : hasChest ? 'Unopened chest'
                : cleared ? 'Cleared' : 'Explored';
            const moveHint = canMoveHere
                ? (path.length > 2 ? '\nClick to retrace steps and move here' : '\nClick to move here')
                : !isCurrent && sealHint
                    ? `\n${sealHint}`
                    : !isCurrent && blocked
                        ? '\nResolve or avoid the encounter first'
                        : !isCurrent && unvisited && room.threatStatus === 'unresolved'
                            ? '\nClear this chamber’s threat first'
                            : '';

            group.append(
                svgEl('circle', {
                    class: 'aethermoor-map-node-main', cx, cy, r: isCurrent ? 12 : 10, fill, stroke,
                    'stroke-width': isCurrent || isQueued ? 2.5 : 1.5,
                    'stroke-dasharray': unvisited && !isQueued ? '3 2' : null
                }),
                labelEl,
                svgEl('title', {}, `${nodeTitle}${isCurrent ? ' (Here)' : ''}\n${statusText}${moveHint}`)
            );
            svg.appendChild(group);
        }

        const mapWrap = el('div', {
            style: { padding: '6px', background: '#101419', border: '1px solid #1f2730', borderRadius: '2px' }
        },
            svg,
            el('div', {
                className: 'aethermoor-vendor-detail',
                style: { fontSize: '10px', textAlign: 'center', marginTop: '4px' },
                text: '● You · ⚔ Threat · ✦ Chest · ✓ Cleared · ⊗ Sealed · ? Unexplored'
            })
        );

        const visitedCount = allRooms.filter(r => r.visited || (isPreviewEnter && r.id === room.id)).length;
        const bossRoom = instance.rooms?.boss_chamber;
        const sealsLeft = bossRoom
            ? (bossRoom.requiresCleared || []).filter(reqId => instance.rooms[reqId]?.threatStatus !== 'cleared').length
            : 0;
        const bossClimaxBound =
            bossRoom?.requiresClimaxBinding !== true ||
            Boolean(instance.bossBoundQuestId);
        const sealNote = bossRoom && bossRoom.threatStatus !== 'cleared'
            ? !bossClimaxBound
                ? ' · Boss Chamber sealed until the regional climax'
                : sealsLeft > 0
                    ? ` · Elites sealing Boss: ${sealsLeft}`
                    : ' · Boss Chamber unsealed'
            : '';

        const section = makeAethermoorSection(
            `SITE MAP · ${instance.label}`,
            `Explored: ${visitedCount}/${allRooms.length} chambers${sealNote} · Status: ${instance.status}` +
                (blocked ? '\nResolve or avoid the encounter before moving.' : ''),
            'world'
        );

        section.appendChild(mapWrap);

        const row = el('div', { className: 'aethermoor-action-row' });

        if (room.chest && !room.chest.opened) {
            const openChest = makeAethermoorAction(
                'Open Chest',
                'quest',
                async () => {
                    openChest.disabled = true;
                    const chestMetadata = getContext().chatMetadata;
                    try {
                        const output = await runStoredMechanic({
                            cases: [{
                                name: 'open_instance_chest',

                                kind: 'instance',
                                action: 'open_chest',
                                instanceId: instance.id
                            }]
                        });
                        assert(
                            output?.ok === true && output.results?.[0]?.ok !== false,
                            output?.results?.[0]?.error || 'Could not open chest'
                        );
                        const chestResult = output.results?.[0]?.result;

                        if (chestResult?.created && chestResult.loot) {
                            aethermoorContractNotifications.push({
                                type: 'loot',
                                metadata: chestMetadata,
                                heading: 'System Log // Chest Opened',
                                rightText: instance.label || 'Vault',
                                accent: '#ffd166',
                                loot: clone(chestResult.loot)
                            });
                            void showNextAethermoorContractNotification();
                        }

                        if (getContext().chatMetadata === chestMetadata) {
                            await renderWorldTab(host);
                        }

                    } catch (error) {
                        openChest.disabled = false;
                        toastr.error(
                            error instanceof Error ? error.message : String(error),
                            'Aethermoor'
                        );
                    }
                }
            );

            openChest.style.borderColor = '#ffd166';
            openChest.style.color = '#ffd166';
            openChest.title = 'An unopened chest is present in this chamber.';
            openChest.disabled = blocked || room.threatStatus === 'unresolved';

            row.appendChild(openChest);
        }

        const leave = makeAethermoorAction(
            isPreviewEnter
                ? 'Cancel entry'
                : room.id === 'entrance'
                    ? 'Leave site'
                    : instance.status === 'exhausted'
                        ? 'Leave site (cleared)'
                        : 'Leave site (retrace out)',
            'world',
            () => {
                if (isPreviewEnter) {
                    clearAethermoorQueuedMove();
                    return;
                }
                copyAethermoorCommand(instanceCommand(instance.id, 'exit'));
            }
        );

        leave.disabled = blocked;
        row.appendChild(leave);
        section.appendChild(row);
        host.appendChild(section);
    }

    async function renderWorldTab(host) {
        let snapshot;

        try {
            snapshot = await readStoredCombatState();
        } catch (error) {
            host.replaceChildren();

            if (!getContext().chatMetadata?.[AETHERMOOR_METADATA_KEY]) {
                const start = makeAethermoorSection(
                    'START CAMPAIGN',
                    'Create the level-1 crew in Thornhaven. This does not ' +
                        'generate a quest, encounter, or opening scene.',
                    'world'
                );

                const button = makeAethermoorAction(
                    'Start Campaign',
                    'world',
                    async () => {
                        button.disabled = true;

                        try {
                            const result = await runStoredMechanic({
                                cases: [{
                                    name: 'initialize_campaign',
                                    kind: 'state',
                                    action: 'initialize'
                                }]
                            });

                            assert(
                                result?.ok === true &&
                                result.initialized === true,
                                result?.error ||
                                    'Could not initialize campaign'
                            );

                            await renderWorldTab(host);
                        } catch (startError) {
                            button.disabled = false;
                            toastr.error(
                                startError instanceof Error
                                    ? startError.message
                                    : String(startError),
                                'Aethermoor'
                            );
                        }
                    }
                );

                start.appendChild(button);
                host.appendChild(start);
                return;
            }

            host.appendChild(
                makeAethermoorSection(
                    'WORLD',
                    error instanceof Error ? error.message : String(error),
                    'world'
                )
            );
            return;
        }

        host.replaceChildren();

        const state = snapshot.state;
        markCampaignViewRendered(snapshot);

        const world = state.world || {};
        const activeQueuedForChat =
            aethermoorQueuedMove?.metadata === getContext().chatMetadata
                ? aethermoorQueuedMove.parsed
                : null;
        const exitingInstance = Boolean(
            state.activeInstanceId &&
            activeQueuedForChat &&
            (
                (activeQueuedForChat.kind === 'instance' && activeQueuedForChat.action === 'exit') ||
                activeQueuedForChat.exitInstanceId === state.activeInstanceId
            )
        );

        const currentLocationId =
            (exitingInstance && state.instances?.[state.activeInstanceId]?.entranceId) ||
            state.currentLocationId ||
            routeNodeId(state.zone, 'outpost');

        const enteringInstanceId =
            !state.activeInstanceId &&
            activeQueuedForChat?.kind === 'instance' &&
            (
                activeQueuedForChat.action === 'enter' ||
                activeQueuedForChat.enterInstanceId === activeQueuedForChat.instanceId
            ) &&
            state.instances?.[activeQueuedForChat.instanceId]?.entranceId === currentLocationId
                ? activeQueuedForChat.instanceId
                : null;

        const encounterBlocked = ['active', 'spotted'].includes(state.encounter?.status);
        const movementBlocked =
            (Boolean(state.activeInstanceId) && !exitingInstance) ||
            encounterBlocked;

        function distanceLabel(destinationId) {
            const route = shortestRoute(state, destinationId);

            if (!route || route.totalSegments <= 0) {
                return null;
            }

            if (route.totalSegments <= 1) return 'Nearby';
            if (route.totalSegments <= 2) return 'Near';
            if (route.totalSegments <= 4) return 'Moderate';
            if (route.totalSegments <= 6) return 'Far';

            return 'Distant';
        }

        function addTravelAction(container, label, destinationId) {
            if (destinationId === currentLocationId) return;

            const distance = distanceLabel(destinationId);

            if (!distance) return;

            const button = makeAethermoorAction(
                `${label} · ${distance}`,
                'world',
                () => copyAethermoorCommand(
                    destinationCommand(destinationId)
                )
            );

            button.disabled = movementBlocked;
            if (state.activeInstanceId && !exitingInstance) {
                button.title = 'Leave the instance before overland travel.';
            }

            container.appendChild(button);
        }

        if ((state.activeInstanceId && !exitingInstance) || enteringInstanceId) {
            appendActiveInstanceSection(host, state, encounterBlocked, enteringInstanceId);
            appendQuestsDrawer(host, state, movementBlocked);
            return;
        }

        if (movementBlocked) {
            host.appendChild(
                makeAethermoorSection(
                    'TRAVEL PAUSED',
                    'Resolve or avoid the encounter before starting or ' +
                        'changing a journey.',
                    'world'
                )
            );
        }
        if (!state.encounter?.instanceId) {
            appendEncounterCard(host, state, 'world');
        }

        const regionMap = world.zones?.[state.zone]?.regionMap || null;
        if (regionMap?.nodes && Object.keys(regionMap.nodes).length > 0) {
            const allNodes = Object.values(regionMap.nodes);
            const interiorNodes = allNodes.filter(n => n.kind !== 'border');
            const exploredCount = interiorNodes.filter(n => n.explored).length;
            const currentRegionNode = regionMap.nodes[currentLocationId] || null;
            const rumorByNode = new Map();
            for (const lead of Object.values(state.leads || {})) {
                if (
                    lead?.kind === 'rumor' &&
                    (lead.status === 'known' || lead.status === 'investigated') &&
                    lead.targetType === 'place'
                ) {
                    const existing = rumorByNode.get(lead.targetId);
                    if (!existing || lead.status === 'known') {
                        rumorByNode.set(lead.targetId, lead);
                    }
                }
            }

            const zoneDungeon = world.zones?.[state.zone]?.dungeon;
            const hideUndiscoveredDungeonPin =
                zoneDungeon?.established === true && zoneDungeon.discovered !== true;

            const questByNode = new Map();
            for (const q of ensureQuestJournal(state).accepted) {
                if (q?.status !== 'in_progress') continue;
                const returning =
                    Boolean(q.objectiveResolution) &&
                    ['rescue_person', 'retrieve_item'].includes(q.structureV2?.family);
                const pinNodeId = returning ? q.turnIn?.locationId : q.destinationId;
                if (!pinNodeId || !regionMap.nodes[pinNodeId]) continue;
                if (
                    hideUndiscoveredDungeonPin &&
                    q.isMsq === true &&
                    pinNodeId === zoneDungeon.entranceNodeId
                ) {
                    continue;
                }
                if (!returning || !questByNode.has(pinNodeId)) {
                    questByNode.set(pinNodeId, q);
                }
            }

            const xs = allNodes.map(n => n.x);
            const ys = allNodes.map(n => n.y);
            const minX = Math.min(...xs);
            const maxX = Math.max(...xs);
            const minY = Math.min(...ys);
            const maxY = Math.max(...ys);

            const step = 36;
            const pad = 22;
            const svgWidth = Math.max(180, (maxX - minX) * step + pad * 2);
            const svgHeight = Math.max(120, (maxY - minY) * step + pad * 2);
            const svgEl = (tag, attrs = {}, text = null) => {
                const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
                for (const [k, v] of Object.entries(attrs)) {
                    if (v !== undefined && v !== null && v !== false) node.setAttribute(k, String(v));
                }
                if (text !== null) node.textContent = text;
                return node;
            };

            const svg = svgEl('svg', { viewBox: `0 0 ${svgWidth} ${svgHeight}`, width: svgWidth, height: svgHeight });
            Object.assign(svg.style, { display: 'block', maxWidth: '100%', height: 'auto', margin: '4px auto 2px' });

            const toPx = node => ({
                cx: pad + (node.x - minX) * step + (svgWidth - ((maxX - minX) * step + pad * 2)) / 2,
                cy: pad + (node.y - minY) * step + (svgHeight - ((maxY - minY) * step + pad * 2)) / 2
            });

            /*
             * Terrain is a geographical background layer.
             * Sites, rumors, quests, fog and movement remain independent.
             * Old maps have no terrain IDs and retain their original look.
             */
            const terrainIds = new Set();

            for (const node of allNodes) {
                const terrain = REGION_TERRAINS[node.terrainId];
                if (!terrain) continue;

                terrainIds.add(node.terrainId);

                const { cx, cy } = toPx(node);
                const cell = svgEl('rect', {
                    x: cx - 17,
                    y: cy - 17,
                    width: 34,
                    height: 34,
                    rx: 5,
                    fill: terrain.color,
                    'fill-opacity': node.explored ? 0.19 : 0.105,
                    stroke: terrain.color,
                    'stroke-opacity': node.explored ? 0.42 : 0.22,
                    'stroke-width': 0.8,
                    'pointer-events': 'none'
                });

                svg.appendChild(cell);
            }

            const drawnEdges = new Set();
            for (const node of allNodes) {
                for (const exitId of node.exits || []) {
                    const other = regionMap.nodes[exitId];
                    if (!other) continue;
                    const edgeKey = [node.id, exitId].sort().join('--');
                    if (drawnEdges.has(edgeKey)) continue;
                    drawnEdges.add(edgeKey);

                    const p1 = toPx(node);
                    const p2 = toPx(other);
                    const bothExplored = node.explored && other.explored;
                    svg.appendChild(svgEl('line', {
                        x1: p1.cx, y1: p1.cy, x2: p2.cx, y2: p2.cy,
                        stroke: bothExplored ? '#4da6ff' : '#2b3542',
                        'stroke-opacity': bothExplored ? 0.65 : 0.7,
                        'stroke-width': bothExplored ? 2 : 1.5,
                        'stroke-dasharray': bothExplored ? null : '3 3'
                    }));
                }
            }

            const activeQueuedNodeId =
                aethermoorQueuedMove?.metadata === getContext().chatMetadata &&
                aethermoorQueuedMove.parsed?.kind === 'travel'
                    ? aethermoorQueuedMove.parsed.destinationId
                    : null;

            for (const node of allNodes) {
                const { cx, cy } = toPx(node);
                const isCurrent = node.id === currentLocationId && !state.currentJourney;
                const isQueued = node.id === activeQueuedNodeId;
                const instance = node.instanceId ? state.instances?.[node.instanceId] : null;
                const openInstance = Boolean(instance && instance.status !== 'exhausted');
                const exhaustedInstance = Boolean(instance && instance.status === 'exhausted');
                const rumor = rumorByNode.get(node.id) || null;
                const openRumor = rumor?.status === 'known';
                const investigatedRumor = rumor?.status === 'investigated';
                const quest = questByNode.get(node.id) || null;
                const isMsqInstance = Boolean(instance?.questId?.startsWith('msq-'));
                const isMsqNode = quest?.isMsq === true || (openInstance && isMsqInstance);
                const isExhaustedMsq = exhaustedInstance && isMsqInstance;
                const isQuestSite = Boolean(instance && (instance.questId || instance.kind === 'quest'));
                const isQuestInstance = openInstance && isQuestSite;
                const isExhaustedQuestInstance = exhaustedInstance && isQuestSite;

                const knownOutdoorElite =
                    node.explored === true &&
                    node.outdoorElite?.status === 'unresolved';

                const defeatedOutdoorElite =
                    node.explored === true &&
                    node.outdoorElite?.status === 'cleared';

                const isSettlement = node.kind === 'settlement';
                const isBorder = node.kind === 'border';
                const path = !isCurrent && !movementBlocked && !state.currentJourney && currentRegionNode
                    ? findRegionPath(regionMap, currentRegionNode.id, node.id)
                    : null;
                const canMoveHere = Boolean(path);

                const fill = isCurrent ? '#1d2d44'
                    : isQueued ? '#2a2312'
                    : isSettlement ? '#1a2b1e'
                    : isMsqNode ? '#3b1c2b'
                    : knownOutdoorElite ? '#361a20'
                    : isQuestInstance ? '#2a2114'
                    : openInstance ? '#26173a'
                    : quest ? '#2a2114'
                    : openRumor ? '#132433'
                    : (exhaustedInstance || investigatedRumor) ? '#181d23'
                    : isBorder ? '#22211a'
                    : node.explored ? '#181d23' : '#101419';
                const stroke = isCurrent ? '#ffffff'
                    : isQueued ? '#ffd166'
                    : isSettlement ? '#4ade80'
                    : isMsqNode ? '#f59e0b'
                    : knownOutdoorElite ? '#f87171'
                    : isQuestInstance ? '#ffd166'
                    : openInstance ? '#c084fc'
                    : quest ? '#d99b26'
                    : openRumor ? '#38bdf8'
                    : (exhaustedInstance || investigatedRumor) ? '#6e7f91'
                    : isBorder ? '#ffd166'
                    : node.explored ? '#4da6ff' : '#4a5568';

                const terrain = REGION_TERRAINS[node.terrainId] || null;

                const showTerrainGlyph = Boolean(
                    terrain &&
                    !isCurrent &&
                    !isSettlement &&
                    !isBorder &&
                    !isMsqNode &&
                    !isExhaustedMsq &&
                    !isQuestInstance &&
                    !isExhaustedQuestInstance &&
                    !openInstance &&
                    !exhaustedInstance &&
                    !knownOutdoorElite &&
                    !defeatedOutdoorElite &&
                    !quest &&
                    !rumor
                );

                const glyph = isCurrent ? '●'
                    : isSettlement ? '⌂'
                    : (isMsqNode || isExhaustedMsq) ? '❖'
                    : (isQuestInstance || isExhaustedQuestInstance) ? '✦'
                    : (openInstance || exhaustedInstance) ? '◆'
                    : quest ? '★'
                    : rumor ? '!'
                    : knownOutdoorElite ? '⚔'
                    : defeatedOutdoorElite ? '✓'
                    : node.entryOnly ? '«'
                    : isBorder ? '»'
                    : showTerrainGlyph ? terrain.glyph
                    : node.explored ? '·' : '?';

                const group = svgEl('g', canMoveHere ? { class: 'aethermoor-map-node-clickable' } : {});
                if (canMoveHere) {
                    group.append(
                        svgEl('circle', { cx, cy, r: 15, fill: 'transparent' }),
                        svgEl('circle', {
                            cx, cy, r: isQueued ? 13 : 12, fill: 'none',
                            stroke: isQueued ? '#ffd166' : '#4da6ff',
                            'stroke-opacity': isQueued ? 0.95 : 0.45,
                            'stroke-width': isQueued ? 2 : 1
                        })
                    );
                    group.addEventListener('click', () => copyAethermoorCommand(destinationCommand(node.id)));
                }

                const labelEl = svgEl('text', {
                    x: cx,
                    y: cy + 3.5,
                    'text-anchor': 'middle',
                    fill: showTerrainGlyph && !isQueued
                        ? terrain.color
                        : glyph === '✓' && !isQueued
                            ? '#6e7f91'
                            : stroke,

                    'font-size': showTerrainGlyph ? 12 : 10,
                    'font-family': '"Segoe UI Symbol", "Noto Sans Symbols", sans-serif',
                    'font-weight': '700'
                }, glyph);

                labelEl.style.pointerEvents = 'none';

                const displayLabel = regionNodeDisplayLabel(state, regionMap, node.id);

                const borderInfo = isBorder && node.onwardOptionId
                    ? world.zones[state.zone].onwardOptions?.find(
                        option => option.id === node.onwardOptionId
                    )
                    : null;
                const selectedDifficulty = ZONE_DIFFICULTIES[
                    world.zones[state.zone].onwardDifficulty || 'standard'
                ] || ZONE_DIFFICULTIES.standard;

                const detailLines = [
                    `${displayLabel}${isCurrent ? ' (Here)' : ''}`,
                    ...(borderInfo ? [
                        '',
                        `Region: ${borderInfo.regionName || borderInfo.flavorLabel}`,
                        `Settlement: ${borderInfo.settlementName || 'Uncharted'}`,
                        `Geography: ${borderInfo.geographyLabel}`,
                        `Regional character: ${borderInfo.flavorLabel}`,
                        ...(borderInfo.transitBridge
                            ? [`Crossing: ${borderInfo.transitBridge}`] : []),
                        '',
                        borderInfo.rumor || borderInfo.flavorHook || '',
                        '',
                        `Difficulty: ${selectedDifficulty.label} (${selectedDifficulty.note})`,
                        isCurrent
                            ? 'Crossing is available below the map.'
                            : 'Reach this border to cross into the region.',
                        ''
                    ] : []),
                    ...(node.entryOnly ? [
                        'Arrival road from the previous region.',
                        'The expedition continues forward from here.'
                    ] : []),
                    ...(terrain ? [`Terrain: ${terrain.label}`] : []),
                    node.explored ? 'Explored' : 'Unexplored (fog)',
                    ...(instance ? [`Site: ${instance.label} (${instance.status})`] : []),
                    ...(quest ? [`Quest: ${quest.title}`] : []),
                    ...(rumor ? [`Rumor${rumor.status === 'investigated' ? ' (investigated)' : ''}: ${rumor.claim}`] : []),
                    ...(node.featureNote && !instance ? [`Noted: ${node.featureNote}`] : []),
                    ...(knownOutdoorElite
                        ? [
                            'Known Elite remains undefeated.',
                            'Returning here reveals its saved encounter.'
                        ]
                        : []),
                    canMoveHere
                        ? knownOutdoorElite
                            ? 'Click to return and confront this Elite'
                            : (node.explored
                                ? 'Click to travel here (fast retrace · no travel roll)'
                                : 'Click to explore this location')

                        : !isCurrent && !movementBlocked && currentRegionNode
                            ? 'Explore an adjacent stretch first to reach this area'
                            : ''
                ].filter(Boolean);

                group.append(
                    svgEl('circle', {
                        class: 'aethermoor-map-node-main', cx, cy, r: isCurrent ? 11 : 9.5,
                        fill, stroke,
                        'stroke-width': isCurrent || isQueued ? 2.5 : 1.5,
                        'stroke-dasharray': !node.explored && !isQueued ? '3 2' : null
                    }),
                    labelEl,
                    svgEl('title', {}, detailLines.join('\n'))
                );
                svg.appendChild(group);
            }
            const currentTerrain =
                REGION_TERRAINS[currentRegionNode?.terrainId] || null;

            const regionalLayout =
                REGION_LAYOUTS[regionMap.topology] || null;

            const locationText = state.currentJourney
                ? `On the road toward ${state.currentJourney.destinationLabel} ` +
                    `(${state.currentJourney.completedSegments}/${state.currentJourney.totalSegments} segments).`
                : currentRegionNode
                    ? `Current location: ${regionNodeDisplayLabel(state, regionMap, currentRegionNode.id)}` +
                        (currentTerrain ? ` · ${currentTerrain.label}` : '')
                    : 'Return to a regional road to use fast-retrace movement.';

            const stayAct = Number(world.zones?.[state.zone]?.stayAct || 1);
            const actSuffix = stayAct > 1 ? ` · Act ${stayAct}` : '';
            const mapSection = makeAethermoorSection(
                `REGIONAL MAP · ${zoneDisplayName(state, state.zone)}${actSuffix} (${exploredCount}/${interiorNodes.length})`,
                regionalLayout
                    ? `${regionalLayout.label}\n${locationText}`
                    : locationText,
                'world'
            );

            const terrainLegend = terrainIds.size > 0
                ? el('div', {
                    style: {
                        display: 'flex',
                        flexWrap: 'wrap',
                        justifyContent: 'center',
                        gap: '3px 12px',
                        marginTop: '8px',
                        paddingTop: '6px',
                        borderTop: '1px solid #2b3542',
                        fontSize: '10px'
                    }
                },
                    [...terrainIds].map(id => {
                        const terrain = REGION_TERRAINS[id];

                        return el('span', {
                            style: {
                                color: terrain.color,
                                whiteSpace: 'nowrap'
                            }
                        },
                            el('b', {
                                style: {
                                    fontFamily: '"Segoe UI Symbol", sans-serif',
                                    fontSize: '12px',
                                    marginRight: '4px'
                                },
                                text: terrain.glyph
                            }),
                            terrain.label
                        );
                    })
                )
                : null;

            mapSection.appendChild(el('div', {
                style: {
                    padding: '6px',
                    background: '#101419',
                    border: '1px solid #1f2730',
                    borderRadius: '2px'
                }
            },
                svg,
                terrainLegend,
                el('div', {
                    className: 'aethermoor-vendor-detail',
                    style: {
                        fontSize: '10px',
                        textAlign: 'center',
                        marginTop: '6px',
                        lineHeight: '1.6'
                    },
                    text:
                        '● You · ⌂ Town · ◆ Delve · ✦ Contract Site · ' +
                        '❖ Main Story · ★ Quest · ! Rumor · » Exit · « Arrival\n' +
                        '⚔ Outdoor Elite · ✓ Elite defeated'

                }),
                el('div', {
                    className: 'aethermoor-vendor-detail',
                    style: {
                        fontSize: '10px',
                        textAlign: 'center',
                        color: '#8395aa',
                        marginTop: '3px'
                    },
                    text: terrainIds.size > 0
                        ? 'Dashed = unexplored · Solid = explored · Click highlighted locations to move'
                        : '? Unexplored · Click highlighted locations to move'
                })
            ));

            const quickActions = el('div', { className: 'aethermoor-action-row' });

            if (
                currentRegionNode?.outdoorElite?.status === 'unresolved' &&
                !movementBlocked &&
                !state.currentJourney &&
                !state.activeInstanceId
            ) {
                const confrontElite = makeAethermoorAction(
                    '⚔ Confront Outdoor Elite',
                    'combat',
                    async () => {
                        confrontElite.disabled = true;

                        try {
                            await runAethermoorPanelCase(
                                host,
                                'world',
                                {
                                    name: 'reveal_saved_outdoor_elite',
                                    kind: 'outdoor_elite',
                                    action: 'reveal',
                                    nodeId: currentRegionNode.id
                                },
                                'Outdoor Elite spotted.'
                            );
                        } finally {
                            confrontElite.disabled = false;
                        }
                    }
                );

                confrontElite.style.borderColor = '#f87171';
                confrontElite.style.color = '#f87171';

                confrontElite.title =
                    'Confront the previously discovered Elite at this location.';

                quickActions.appendChild(confrontElite);
            }

            const hereInstance =
                (currentRegionNode?.instanceId && state.instances?.[currentRegionNode.instanceId]) ||
                Object.values(state.instances || {}).find(
                    site => site?.zone === state.zone && site.entranceId === currentLocationId
                ) ||
                null;
            if (hereInstance && !state.currentJourney) {
                if (exitingInstance && state.activeInstanceId === hereInstance.id) {
                    quickActions.appendChild(makeAethermoorAction(
                        `Stay inside ${hereInstance.label} (cancel exit)`,
                        'world',
                        () => clearAethermoorQueuedMove()
                    ));
                } else {
                    const enterBtn = makeAethermoorAction(
                        `Enter ${hereInstance.label}`,
                        'world',
                        () => copyAethermoorCommand(instanceCommand(hereInstance.id, 'enter'))
                    );
                    enterBtn.disabled = movementBlocked;
                    if (movementBlocked) {
                        enterBtn.title = 'Resolve or avoid the encounter before entering.';
                    }
                    quickActions.appendChild(enterBtn);
                }
            }

            const borderOpt = currentRegionNode?.kind === 'border' && currentRegionNode.onwardOptionId
                ? (world.zones?.[state.zone]?.onwardOptions || []).find(o => o.id === currentRegionNode.onwardOptionId)
                : null;
            const nextZ = world.zones?.[state.zone + 1];
            const nextS = nextZ ? world.settlements?.[nextZ.primarySettlementId] : null;
            if (borderOpt && nextZ && nextS && nextZ.visited !== true &&
                !movementBlocked && !state.currentJourney) {
                const targetName = borderOpt.regionName || borderOpt.flavorLabel;
                const difficulty = ZONE_DIFFICULTIES[
                    world.zones[state.zone].onwardDifficulty || 'standard'
                ] || ZONE_DIFFICULTIES.standard;
                const journal = ensureQuestJournal(state);
                const unfinished = [...journal.accepted, ...journal.offered]
                    .filter(q =>
                        (q.msq?.zone ?? q.seed?.zone) === state.zone &&
                        ['offered', 'in_progress'].includes(q.status)
                    );
                const storyOpen = world.zones[state.zone].msq?.status === 'active';

                mapSection.appendChild(el('div', {
                    className: 'aethermoor-ui-text',
                    style: { color: '#ffd166', marginTop: '6px' },
                    text: [
                        `${borderOpt.direction} Road · ${targetName}`,
                        `Settlement: ${borderOpt.settlementName || 'Uncharted'}`,
                        `${borderOpt.geographyLabel} · ${borderOpt.flavorLabel}`,
                        borderOpt.rumor || borderOpt.flavorHook,
                        `Difficulty: ${difficulty.label} (${difficulty.note})`
                    ].filter(Boolean).join('\n')
                }));

                const crossBtn = makeAethermoorAction(
                    `Cross ${borderOpt.direction} Border → ${targetName}`,
                    'quest',
                    () => {
                        const confirmed = window.confirm([
                            `Travel to ${targetName}?`,
                            '',
                            `Settlement: ${borderOpt.settlementName || 'Uncharted'}`,
                            `Geography: ${borderOpt.geographyLabel}`,
                            `Region: ${borderOpt.flavorLabel}`,
                            `Difficulty: ${difficulty.label} (${difficulty.note})`,
                            '',
                            'You will arrive at the opposite border of the new map.',
                            'You must explore your way to the settlement.',
                            '',
                            ...(unfinished.length ? [
                                'The following unfinished quests will be retired:',
                                ...unfinished.map(q => `• ${q.title}`),
                                ''
                            ] : []),
                            ...(storyOpen ? ['The unfinished regional story will end.', ''] : []),
                            'You cannot return to this region.',
                            'Cross on your next message?'
                        ].join('\n'));
                        if (!confirmed) return;
                        copyAethermoorCommand(
                            destinationCommand(`cross:${borderOpt.id}`)
                        );
                    }
                );
                crossBtn.style.borderColor = '#ffd166';
                crossBtn.style.color = '#ffd166';
                quickActions.appendChild(crossBtn);
            }

            if (quickActions.childElementCount > 0) {
                mapSection.appendChild(quickActions);
            }

            if (regionMap.enRoute === true) {
                const curZ = world.zones?.[state.zone];
                const curS = curZ ? world.settlements?.[curZ.primarySettlementId] : null;
                const curDiff = ZONE_DIFFICULTIES[curZ?.difficulty || 'standard'] || ZONE_DIFFICULTIES.standard;
                const pitchLine = curZ?.flavor?.customPitch
                    ? `\nPremise: ${curZ.flavor.customPitch}`
                    : '';
                host.appendChild(
                    makeAethermoorSection(
                        `EN ROUTE · ${zoneDisplayName(state, state.zone).toUpperCase()}`,
                        `Heading${curZ?.arrivalFrom?.direction ? ` ${curZ.arrivalFrom.direction}` : ''} toward ${curZ?.geography?.description || 'distant territory'} · ` +
                            `Settlement ahead: ${curS?.nameEstablished ? curS.label : 'Uncharted'} · ` +
                            `Difficulty: ${curDiff.label} (${curDiff.note})` +
                            pitchLine +
                            '\nTravel at your own pace in chat (flight, barge, caravan) — no encounters, quests, or story setup trigger while en route. Click the highlighted entry tile below when you arrive and start exploring.',
                        'quest'
                    )
                );
            }

            host.appendChild(mapSection);
        }

        const offMapInstances = Object.values(state.instances || {}).filter(site =>
            site &&
            site.zone === state.zone &&
            site.status !== 'exhausted' &&
            site.id !== `instance-z${state.zone}-known` &&
            (!regionMap?.nodes || !regionMap.nodes[site.entranceId])
        );
        if (offMapInstances.length > 0 && !state.currentJourney) {
            const sitesSection = makeAethermoorSection(
                'DISCOVERED SITES',
                'Discovered off-map sites in this region.',
                'world'
            );
            for (const site of offMapInstances) {
                if (site.entranceId === currentLocationId) {
                    const enterBtn = makeAethermoorAction(
                        `Enter ${site.label}`,
                        'world',
                        () => copyAethermoorCommand(instanceCommand(site.id, 'enter'))
                    );
                    enterBtn.disabled = movementBlocked;
                    if (movementBlocked) {
                        enterBtn.title = 'Resolve or avoid the encounter before entering.';
                    }
                    sitesSection.appendChild(enterBtn);
                } else {
                    addTravelAction(sitesSection, `Travel to ${site.label}`, site.entranceId);
                }
            }
            host.appendChild(sitesSection);
        }

        const nearbySettlement = Object.values(

            world.settlements || {}
        ).find(settlement =>
            currentLocationId === `outskirts-${settlement.id}`
        );

        if (nearbySettlement) {
            const returnSection = makeAethermoorSection(
                'RETURN TO SETTLEMENT',
                `The crew is outside ${nearbySettlement.label}. ` +
                    'Returning uses the saved nearby route.',
                'world'
            );

            const returnButton = makeAethermoorAction(
                `Return to ${nearbySettlement.label}`,
                'world',
                () => copyAethermoorCommand(
                    destinationCommand(nearbySettlement.locationId)
                )
            );

            returnButton.disabled = movementBlocked;
            returnSection.appendChild(returnButton);
            host.appendChild(returnSection);
        }

        const journey = state.currentJourney;
        if (journey) {
            const arrivalPending =
                journey.completedSegments === journey.totalSegments;

            const section = makeAethermoorSection(
                'CURRENT JOURNEY',
                `Destination: ${journey.destinationLabel}\n` +
                    (
                        arrivalPending
                            ? 'Route completed; arrival awaiting confirmation.'
                            : 'Journey underway.'
                    ) +
                    (
                        movementBlocked
                            ? '\nResolve or avoid the encounter before continuing.'
                            : '\nChoose this destination to continue, or another destination to change direction.'
                    ),
                'world'
            );

            const journeyRow = el('div', { className: 'aethermoor-action-row' });
            const continueButton = makeAethermoorAction(
                arrivalPending
                    ? `Finish journey to ${journey.destinationLabel}`
                    : `Continue to ${journey.destinationLabel}`,
                'world',
                () => copyAethermoorCommand(
                    destinationCommand(journey.destinationId)
                )
            );

            continueButton.disabled = movementBlocked;
            journeyRow.appendChild(continueButton);

            if (
                journey.completedSegments > 0 &&
                journey.originId &&
                journey.originId !== journey.destinationId
            ) {
                const originLabel = regionMap?.nodes?.[journey.originId]
                    ? regionNodeDisplayLabel(state, regionMap, journey.originId)
                    : (state.places?.[journey.originId]?.label || 'previous stop');
                const turnBackButton = makeAethermoorAction(
                    `Turn back to ${originLabel}`,
                    'world',
                    () => copyAethermoorCommand(destinationCommand(journey.originId))
                );
                turnBackButton.disabled = movementBlocked;
                journeyRow.appendChild(turnBackButton);
            }

            section.appendChild(journeyRow);
            host.appendChild(section);
        }

        appendQuestsDrawer(host, state, movementBlocked);
        const nextZone = world.zones?.[state.zone + 1];
        const nextSettlement = nextZone
            ? world.settlements?.[nextZone.primarySettlementId]
            : null;

        if (!journey && !regionMap?.nodes) {
        const exploreSection = makeAethermoorSection(
            'EXPLORE',
            'Travel without choosing a destination.',
            'world'
        );

            const exploreRow = el('div', { className: 'aethermoor-action-row' });
            const exploreButton = makeAethermoorAction(
                'Explore the surrounding region',
                'world',
                () => copyAethermoorCommand(
                    exploreRegionCommand()
                )
            );

            exploreButton.disabled = movementBlocked;
            exploreRow.appendChild(exploreButton);

            exploreSection.appendChild(exploreRow);
            host.appendChild(exploreSection);
        }

        if (nextSettlement?.locationId && nextZone) {
            const currentZone = world.zones?.[state.zone];
            const onwardOptions = Array.isArray(currentZone?.onwardOptions) ? currentZone.onwardOptions : [];
            const isEnRoute = currentZone?.regionMap?.enRoute === true;
            const canChangeRoads = nextZone.visited !== true &&
                !movementBlocked && !journey && !activeQueuedForChat?.crossing;

            const onward = el('div', {
                style: { display: 'grid', gap: '7px', marginTop: '8px' }
            });

            if (nextZone.visited !== true && onwardOptions.length > 0) {
                const history = world.flavorHistory || {};
                const activeDiffKey = isEnRoute
                    ? (currentZone.difficulty || 'standard')
                    : (currentZone.onwardDifficulty || 'standard');
                const selectedDiff = ZONE_DIFFICULTIES[activeDiffKey] || ZONE_DIFFICULTIES.standard;
                const diffRow = el('div', { className: 'aethermoor-action-row' });
                for (const diff of Object.values(ZONE_DIFFICULTIES)) {
                    const isPicked = diff.id === activeDiffKey;
                    const diffBtn = el('button', {
                        type: 'button',
                        className: 'aethermoor-trade-option',
                        style: { marginTop: '0', textAlign: 'center', flex: '1 1 0' },
                        attrs: { 'aria-pressed': String(isPicked) },
                        disabled: !canChangeRoads,
                        title: isEnRoute
                            ? `Updates this en-route region to crew level ${diff.offset >= 0 ? `+${diff.offset}` : diff.offset} (${diff.note}).`
                            : `Snapshots the next region or extended stay to crew level ${diff.offset >= 0 ? `+${diff.offset}` : diff.offset} (${diff.note}).`,
                        onClick: async e => {
                            if (isPicked) return;
                            e.currentTarget.disabled = true;
                            await runAethermoorPanelCase(
                                host,
                                'world',
                                {
                                    name: 'set_onward_difficulty',
                                    kind: 'world',
                                    action: 'set_difficulty',
                                    difficulty: diff.id
                                },
                                isEnRoute
                                    ? `Destination difficulty updated to ${diff.label} (${diff.note}).`
                                    : `Next region difficulty set to ${diff.label} (${diff.note}).`
                            );
                        }
                    },
                        el('div', { className: 'aethermoor-vendor-name', text: diff.label }),
                        el('div', { className: 'aethermoor-vendor-detail', text: diff.note })
                    );
                    diffRow.appendChild(diffBtn);
                }
                onward.append(
                    el('div', {
                        className: 'aethermoor-ui-heading',
                        style: { marginTop: '4px' },
                        text: isEnRoute
                            ? 'DESTINATION DIFFICULTY (STILL EN ROUTE)'
                            : 'NEXT REGION / ACT DIFFICULTY (MECHANICAL ONLY)'
                    }),
                    diffRow
                );

                const regionName = zoneDisplayName(state, state.zone);
                const homeSettlement = world.settlements?.[currentZone.primarySettlementId];
                const homeLabel = homeSettlement?.label || 'the settlement';
                const nextAct = (Number(currentZone.stayAct) || 1) + 1;
                const atFreeSettlement = Boolean(freeZoneSettlement(state));
                const spineReady = currentZone?.spine?.established === true;
                const hasPendingCompletions =
                    Array.isArray(state.pendingQuestCompletions) &&
                    state.pendingQuestCompletions.length > 0;
                const canExtendStay =
                    canChangeRoads &&
                    !isEnRoute &&
                    atFreeSettlement &&
                    spineReady &&
                    !hasPendingCompletions;

                const extendHint = isEnRoute
                    ? 'Step onto the regional map and reach its settlement first.'
                    : !atFreeSettlement
                        ? `Return to ${homeLabel} and resolve travel or combat to extend your stay.`
                        : !spineReady
                            ? 'Send a reply first to establish this region’s story spine.'
                            : hasPendingCompletions
                                ? 'Confirm pending quest completions before extending your stay.'
                                : `Stay in ${regionName} (${homeLabel}) with your locals and reputation intact. Generates a fresh overland map, re-snapshots progression to Level ${state.crew.level} (${selectedDiff.label}), and starts Act ${nextAct}.`;

                const extendBtn = makeAethermoorAction(
                    `Extend Stay in ${regionName} (Act ${nextAct})`,
                    'quest',
                    async () => {
                        const journal = ensureQuestJournal(state);
                        const unfinished = [...journal.accepted, ...journal.offered]
                            .filter(q =>
                                (q.msq?.zone ?? q.seed?.zone) === state.zone &&
                                ['offered', 'in_progress'].includes(q.status)
                            );
                        const storyOpen = currentZone.msq?.status === 'active';

                        const confirmed = window.confirm([
                            `Extend your stay in ${regionName} (Act ${nextAct})?`,
                            '',
                            `Settlement: ${homeLabel} (reputation & pinned locals carry over)`,
                            `Difficulty: ${selectedDiff.label} (${selectedDiff.note}) at Level ${state.crew.level}`,
                            '',
                            'This will:',
                            '• Generate a fresh unexplored overland map centered on town',
                            '• Begin a sequel regional Main Story building on what happened here',
                            '• Keep your existing neighboring border roads intact',
                            ...(unfinished.length ? [
                                '',
                                'Unfinished quests from the current act will be retired:',
                                ...unfinished.map(q => `• ${q.title}`)
                            ] : []),
                            ...(storyOpen ? ['', 'The current act’s unfinished Main Story will close as left open.'] : []),
                            '',
                            'Continue into Act ' + nextAct + ' now?'
                        ].join('\n'));
                        if (!confirmed) return;

                        extendBtn.disabled = true;
                        try {
                            const out = await runAethermoorPanelCase(
                                host,
                                'world',
                                {
                                    name: 'extend_stay_region',
                                    kind: 'world',
                                    action: 'extend_stay'
                                },
                                `Extended stay in ${regionName} (Act ${nextAct}). Fresh map ready.`
                            );
                            if (out && aethermoorQueuedMove) {
                                clearAethermoorQueuedMove();
                            }
                        } finally {
                            extendBtn.disabled = false;
                        }
                    }
                );
                extendBtn.disabled = !canExtendStay;
                extendBtn.title = extendHint;
                if (canExtendStay) {
                    extendBtn.style.borderColor = '#4ade80';
                    extendBtn.style.color = '#4ade80';
                }

                onward.append(
                    el('div', {
                        className: 'aethermoor-ui-heading',
                        style: { marginTop: '8px' },
                        text: 'EXTEND STAY IN THIS REGION'
                    }),
                    el('div', {
                        className: 'aethermoor-ui-text',
                        text: extendHint
                    }),
                    extendBtn
                );

                const currentFlavorId = isEnRoute ? (currentZone.flavor?.id || 'custom') : 'custom';
                const currentProfile = isEnRoute ? (currentZone.geography?.profile || '') : '';
                const currentDirection = isEnRoute ? (currentZone.arrivalFrom?.direction || '') : '';
                const currentRegionName = isEnRoute && currentZone.nameSource === 'established'
                    ? currentZone.name
                    : '';
                const currentSettlementName = isEnRoute && homeSettlement?.nameEstablished === true
                    ? homeSettlement.label
                    : '';
                const currentPitch = isEnRoute ? (currentZone.flavor?.customPitch || '') : '';

                const swerveHeadings = [
                    ['East', 'East (arrive on West edge)'],
                    ['Northeast', 'Northeast (arrive on Southwest edge)'],
                    ['North', 'North (arrive on South edge)'],
                    ['Northwest', 'Northwest (arrive on Southeast edge)'],
                    ['West', 'West (arrive on East edge)'],
                    ['Southwest', 'Southwest (arrive on Northeast edge)'],
                    ['South', 'South (arrive on North edge)'],
                    ['Southeast', 'Southeast (arrive on Northwest edge)']
                ];

                const flavorSelect = el('select', { className: 'text_pole', style: { marginTop: '6px' } },
                    el('option', {
                        value: 'custom',
                        text: 'Flavor: Custom / Aether-Net Match (no Pre-Calamity card)',
                        selected: currentFlavorId === 'custom'
                    }),
                    Object.values(WORLD_FLAVORS).map(card => el('option', {
                        value: card.id,
                        text: `Flavor: ${card.label}${history[card.id]?.usedCount > 0 ? ' (visited · splinter)' : ''}`,
                        selected: currentFlavorId === card.id
                    }))
                );
                const terrainSelect = el('select', { className: 'text_pole', style: { marginTop: '6px' } },
                    el('option', {
                        value: '',
                        text: 'Terrain: Auto (match flavor, or river valley)',
                        selected: currentProfile === ''
                    }),
                    Object.entries(WORLD_GEOGRAPHY).map(([key, geo]) => el('option', {
                        value: key,
                        text: `Terrain: ${geo.label}`,
                        selected: currentProfile === key
                    }))
                );
                const directionSelect = el('select', { className: 'text_pole', style: { marginTop: '6px' } },
                    el('option', {
                        value: '',
                        text: 'Heading: Auto (random arrival edge)',
                        selected: currentDirection === ''
                    }),
                    swerveHeadings.map(([dir, label]) => el('option', {
                        value: dir,
                        text: `Heading: ${label}`,
                        selected: currentDirection === dir
                    }))
                );
                const regionNameInput = el('input', {
                    type: 'text',
                    className: 'text_pole',
                    maxLength: 60,
                    value: currentRegionName,
                    style: { marginTop: '6px' },
                    placeholder: 'Optional region name (leave blank for GM to name)'
                });
                const settlementNameInput = el('input', {
                    type: 'text',
                    className: 'text_pole',
                    maxLength: 60,
                    value: currentSettlementName,
                    style: { marginTop: '6px' },
                    placeholder: 'Optional settlement name (leave blank for GM to name)'
                });
                const pitchInput = el('textarea', {
                    className: 'text_pole',
                    rows: 3,
                    maxLength: 500,
                    value: currentPitch,
                    style: { marginTop: '6px', resize: 'vertical' },
                    placeholder: 'Optional regional premise / Aether-Net pitch (grounded in 300-years-post-Calamity Aethermoor)'
                });

                const canSwerveNow = canChangeRoads && !hasPendingCompletions;
                const applySwerve = makeAethermoorAction(
                    isEnRoute ? 'Update Charted Destination' : 'Swerve → Generate New Region',
                    'quest',
                    async () => {
                        const pickedFlavor = flavorSelect.value;
                        const pickedProfile = terrainSelect.value || null;
                        const pickedDir = directionSelect.value || null;
                        const pickedRegion = regionNameInput.value.trim();
                        const pickedSettlement = settlementNameInput.value.trim();
                        const pickedPitch = pitchInput.value.trim();

                        const flavorLabel = pickedFlavor === 'custom'
                            ? 'Custom / Aether-Net Match'
                            : (WORLD_FLAVORS[pickedFlavor]?.label || pickedFlavor);
                        const terrainLabel = pickedProfile
                            ? (WORLD_GEOGRAPHY[pickedProfile]?.label || pickedProfile)
                            : 'Auto';

                        const journal = ensureQuestJournal(state);
                        const unfinished = isEnRoute
                            ? []
                            : [...journal.accepted, ...journal.offered].filter(q =>
                                (q.msq?.zone ?? q.seed?.zone) === state.zone &&
                                ['offered', 'in_progress'].includes(q.status)
                            );
                        const storyOpen = !isEnRoute && currentZone.msq?.status === 'active';

                        const confirmed = window.confirm([
                            isEnRoute
                                ? `Rebuild charted destination map (${pickedRegion || terrainLabel})?`
                                : `Swerve and generate a new regional map (${pickedRegion || terrainLabel})?`,
                            '',
                            `Terrain: ${terrainLabel}`,
                            `Flavor: ${flavorLabel}`,
                            `Settlement: ${pickedSettlement || 'GM will name on arrival'}`,
                            `Heading: ${pickedDir || 'Auto'}`,
                            `Difficulty: ${selectedDiff.label} (${selectedDiff.note}) at Level ${state.crew.level}`,
                            ...(pickedPitch ? ['', `Premise: ${pickedPitch.slice(0, 160)}${pickedPitch.length > 160 ? '…' : ''}`] : []),
                            '',
                            'Your journey stays 100% in fiction (barge, flight, caravan — no mobs or quests en route).',
                            'Map exploration and story setup resume when you click the first tile on the new map.',
                            ...(unfinished.length ? [
                                '',
                                'The following unfinished quests will be retired:',
                                ...unfinished.map(q => `• ${q.title}`)
                            ] : []),
                            ...(storyOpen ? ['', 'The unfinished regional story will end.'] : []),
                            ...(!isEnRoute ? ['', 'You cannot return to the previous region.'] : [])
                        ].join('\n'));
                        if (!confirmed) return;

                        applySwerve.disabled = true;
                        try {
                            const out = await runAethermoorPanelCase(
                                host,
                                'world',
                                {
                                    name: 'swerve_depart_region',
                                    kind: 'world',
                                    action: 'swerve_depart',
                                    flavorId: pickedFlavor,
                                    ...(pickedProfile ? { profile: pickedProfile } : {}),
                                    ...(pickedDir ? { direction: pickedDir } : {}),
                                    ...(pickedRegion ? { regionName: pickedRegion } : {}),
                                    ...(pickedSettlement ? { settlementName: pickedSettlement } : {}),
                                    ...(pickedPitch ? { customPitch: pickedPitch } : {})
                                },
                                isEnRoute
                                    ? 'Charted destination updated.'
                                    : 'New region map generated (En Route). Step onto tile 1 when you arrive in fiction.'
                            );
                            if (out && aethermoorQueuedMove) {
                                clearAethermoorQueuedMove();
                            }
                        } finally {
                            applySwerve.disabled = false;
                        }
                    }
                );
                applySwerve.disabled = !canSwerveNow;
                applySwerve.style.marginTop = '6px';
                if (canSwerveNow) {
                    applySwerve.style.borderColor = '#ffd166';
                    applySwerve.style.color = '#ffd166';
                }

                onward.appendChild(el('details', { className: 'aethermoor-knowledge', style: { marginTop: '6px' } },
                    el('summary', {
                        className: 'aethermoor-ui-heading',
                        text: isEnRoute
                            ? 'RE-CHART DESTINATION (STILL EN ROUTE)'
                            : 'SWERVE · CHART EXPEDITION (GENERATE NEW REGION)'
                    }),
                    el('div', {
                        className: 'aethermoor-ui-text',
                        style: { marginTop: '6px' },
                        text: 'Browse Aether-Net in chat first, or fill in your own terrain and premise. Immediately builds the new map and places you on its edge (En Route) so your journey stays purely fictional until you click tile 1.'
                    }),
                    flavorSelect,
                    terrainSelect,
                    directionSelect,
                    regionNameInput,
                    settlementNameInput,
                    pitchInput,
                    applySwerve
                ));
            }

            if (nextZone.visited !== true && onwardOptions.length > 0) {
                host.appendChild(el('details', {
                    className: 'aethermoor-knowledge',
                    open: Boolean(renderWorldTab.onwardOpen),
                    onToggle: e => {
                        renderWorldTab.onwardOpen = e.currentTarget.open;
                    }
                },
                    el('summary', {
                        className: 'aethermoor-ui-heading',
                        text: 'REGIONAL SETTINGS · DIFFICULTY, EXTEND STAY & SWERVE'
                    }),
                    onward
                ));
            }
        }
    }
    function renderAethermoorTab(tab) {
        const views = ensureAethermoorTabViews();
        const state = getContext().chatMetadata?.[
            AETHERMOOR_METADATA_KEY
        ]?.state;

        const settlementAvailable = Boolean(freeZoneSettlement(state));
        if (
            ((tab === 'shops' || tab === 'aethernet') && !settlementAvailable) ||
            tab === 'quests' ||
            tab === 'instances'
        ) {
            tab = 'world';
            aethermoorActiveTab = 'world';
        }

        for (const [name, view] of Object.entries(views)) {
            view.hidden = name !== tab;
        }

        for (const button of aethermoorPanelElement
            .querySelectorAll('.aethermoor-tab')) {
            button.classList.toggle(
                'active',
                button.dataset.tab === tab
            );

            if (button.dataset.tab === 'shops') {
                button.disabled = !settlementAvailable;
                button.title = settlementAvailable
                    ? 'Open settlement shops'
                    : 'Shops are available at a free settlement';
            }

            if (button.dataset.tab === 'aethernet') {
                button.disabled = !settlementAvailable;
                button.title = settlementAvailable
                    ? 'Open Aether-Net Trade-Stream'
                    : 'Aether-Net is available at a free settlement';
            }
        }

        if (tab === 'combat') {
            openCombatPanel(views.combat);
        } else if (tab === 'world') {
            renderWorldTab(views.world);
        } else if (tab === 'inventory') {
            renderInventoryTab(views.inventory);
        } else if (tab === 'shops') {
            renderShopsTab(views.shops);
        } else if (tab === 'achievements') {
            renderAchievementsTab(views.achievements);
        } else if (tab === 'aethernet') {
            renderAetherNetTab(views.aethernet);
        }
    }

    const AETHERMOOR_PANEL_GEOMETRY_KEY = 'aethermoorMainPanelGeometry';
    const AETHERMOOR_SHOP_GEOMETRY_KEY = 'aethermoorShopWindowGeometry';
    const AETHERMOOR_HERBALIST_GEOMETRY_KEY = 'aethermoorHerbalistWindowGeometry';
    const AETHERMOOR_INN_GEOMETRY_KEY = 'aethermoorInnWindowGeometry';
    const AETHERMOOR_CHARSHEET_GEOMETRY_KEY = 'aethermoorCharSheetWindowGeometry';
    const AETHERMOOR_COMBAT_GEOMETRY_KEY = 'aethermoorCombatWindowGeometry';

    function restoreAethermoorPanelGeometry(panel, storageKey = AETHERMOOR_PANEL_GEOMETRY_KEY) {
        try {
            const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
            if (
                !saved ||
                !Number.isFinite(saved.left) ||
                !Number.isFinite(saved.top) ||
                !Number.isFinite(saved.width) ||
                !Number.isFinite(saved.height)
            ) {
                return;
            }

            const width = Math.max(320, Math.min(saved.width, window.innerWidth - 24));
            const height = Math.max(240, Math.min(saved.height, window.innerHeight - 24));

            panel.style.left = `${Math.max(0, Math.min(saved.left, window.innerWidth - width))}px`;
            panel.style.top = `${Math.max(0, Math.min(saved.top, window.innerHeight - height))}px`;
            panel.style.right = 'auto';
            panel.style.bottom = 'auto';
            panel.style.transform = 'none';
            panel.style.width = `${width}px`;
            panel.style.height = `${height}px`;
        } catch (error) {
            console.warn('Aethermoor: Could not restore main panel geometry', error);
        }
    }

    function saveAethermoorPanelGeometry(panel, storageKey = AETHERMOOR_PANEL_GEOMETRY_KEY) {
        const rect = panel.getBoundingClientRect();
        try {
            localStorage.setItem(
                storageKey,
                JSON.stringify({ left: rect.left, top: rect.top, width: rect.width, height: rect.height })
            );
        } catch (error) {
            console.warn('Aethermoor: Could not save main panel geometry', error);
        }
    }

    function enableAethermoorPanelDragging(header, panel, storageKey = AETHERMOOR_PANEL_GEOMETRY_KEY) {
        header.addEventListener('pointerdown', event => {
            if (event.button !== 0 || event.target.closest('button')) return;
            event.preventDefault();

            const rect = panel.getBoundingClientRect();
            const offsetX = event.clientX - rect.left;
            const offsetY = event.clientY - rect.top;
            const pointerId = event.pointerId;

            panel.style.left = `${rect.left}px`;
            panel.style.top = `${rect.top}px`;
            panel.style.right = 'auto';
            panel.style.bottom = 'auto';
            panel.style.transform = 'none';
            header.setPointerCapture(pointerId);

            function movePanel(moveEvent) {
                if (moveEvent.pointerId !== pointerId) return;
                const maxLeft = Math.max(0, window.innerWidth - panel.offsetWidth);
                const maxTop = Math.max(0, window.innerHeight - panel.offsetHeight);
                panel.style.left = `${Math.max(0, Math.min(maxLeft, moveEvent.clientX - offsetX))}px`;
                panel.style.top = `${Math.max(0, Math.min(maxTop, moveEvent.clientY - offsetY))}px`;
            }

            function stopMoving(stopEvent) {
                if (stopEvent.pointerId !== pointerId) return;
                header.removeEventListener('pointermove', movePanel);
                header.removeEventListener('pointerup', stopMoving);
                header.removeEventListener('pointercancel', stopMoving);
                header.removeEventListener('lostpointercapture', stopMoving);
                if (header.hasPointerCapture(pointerId)) header.releasePointerCapture(pointerId);
                saveAethermoorPanelGeometry(panel, storageKey);
            }

            header.addEventListener('pointermove', movePanel);
            header.addEventListener('pointerup', stopMoving);
            header.addEventListener('pointercancel', stopMoving);
            header.addEventListener('lostpointercapture', stopMoving);
        });
    }

    function attachAethermoorWindowGeometry(panel, header, storageKey = AETHERMOOR_PANEL_GEOMETRY_KEY) {
        restoreAethermoorPanelGeometry(panel, storageKey);
        enableAethermoorPanelDragging(header, panel, storageKey);
        panel.addEventListener('pointerup', () => {
            setTimeout(() => {
                if (panel.isConnected) saveAethermoorPanelGeometry(panel, storageKey);
            }, 0);
        });
    }

    function updateAethermoorPauseButton() {
        const button = document.getElementById('aethermoor_pause_button');
        if (!button) return;

        const paused = isHandoffsPaused();
        button.setAttribute('aria-pressed', String(paused));
        button.style.color = paused ? '#ffd166' : '';
        button.style.borderColor = paused ? '#ffd166' : '';
        button.title = paused
            ? 'Roleplay handoffs are paused — click to resume.'
            : 'Pause roleplay handoffs for debugging (queued results are kept).';
    }

    function openAethermoorPanel() {
        addAethermoorPanelStyles();
        if (aethermoorPanelElement && aethermoorPanelOpen) {
            aethermoorPanelElement.hidden = true;
            aethermoorPanelOpen = false;
            return;
        }

        if (!aethermoorPanelElement) {
            const header = el('header', { className: 'aethermoor-panel-header' },
                el('div', { className: 'aethermoor-panel-title', text: 'AETHERMOOR' }),
                el('div', { className: 'aethermoor-shop-header-actions' },
                    el('button', {
                        id: 'aethermoor_pause_button',
                        type: 'button',
                        className: 'aethermoor-panel-close',
                        text: 'Pause',
                        onClick: () => setHandoffsPaused(!isHandoffsPaused())
                    }),
                    el('button', {
                        id: 'aethermoor_debug_button',
                        type: 'button',
                        className: 'aethermoor-panel-close',
                        text: 'Debug',
                        title: 'Open Aethermoor diagnostics and campaign reset',
                        onClick: openNarrationDebug
                    }),
                    el('button', {
                        type: 'button',
                        className: 'aethermoor-panel-close',
                        text: 'Close',
                        onClick: () => {
                            aethermoorPanelElement.hidden = true;
                            aethermoorPanelOpen = false;
                        }
                    })
                )
            );

            const panel = el('section', {
                className: 'aethermoor-panel',
                attrs: { role: 'dialog', 'aria-label': 'Aethermoor' }
            },
                header,
                el('div', { className: 'aethermoor-status-strip', attrs: { 'aria-label': 'Crew status' }, hidden: true }),
                el('div', { className: 'aethermoor-queued-move', attrs: { 'aria-label': 'Queued movement' }, hidden: true }),
                el('nav', { className: 'aethermoor-tabs' },
                    [
                        ['combat', 'Combat'], ['world', 'World'], ['inventory', 'Inventory'],
                        ['shops', 'Shops'], ['achievements', 'Achievements'], ['aethernet', 'Aether-Net']
                    ].map(([tab, label]) => el('button', {
                        type: 'button',
                        className: 'aethermoor-tab',
                        dataset: { tab },
                        text: label,
                        onClick: () => {
                            aethermoorActiveTab = tab;
                            renderAethermoorTab(tab);
                        }
                    }))
                ),
                el('main', { className: 'aethermoor-panel-content' })
            );

            document.body.appendChild(panel);
            attachAethermoorWindowGeometry(panel, header);
            aethermoorPanelElement = panel;
        }

        updateAethermoorPauseButton();
        updateAethermoorQueuedMoveBar();
        aethermoorPanelElement.hidden = false;
        aethermoorPanelOpen = true;
        renderAethermoorTab(aethermoorActiveTab);
    }

    function createAethermoorController() {
        if (document.getElementById('aethermoor_main_button')) return;
        const composer = document.querySelector('#send_form');
        if (!composer) {
            console.warn('Aethermoor: chat composer not found; main button not added');
            return;
        }

        composer.insertBefore(el('button', {
            id: 'aethermoor_main_button',
            type: 'button',
            className: 'menu_button',
            text: 'Aethermoor',
            title: 'Open Aethermoor controls',
            onClick: openAethermoorPanel
        }), composer.firstChild);
    }
    async function readStoredCombatState() {
        const result = await runStoredMechanic({
            cases: [{
                kind: 'state',
                action: 'export',
                name: 'combat_ui_state'
            }]
        });

        assert(
            result?.ok === true && result.state,
            'Could not read saved Aethermoor state'
        );

        result.inventoryGuard = {
            metadata: getContext().chatMetadata,
            revision: result.revision,
            worldSeed: result.state.world.seed
        };
        return result;
    }

    function combatStatusText(state) {
        const encounter = state.encounter;

        if (!encounter) return 'No encounter.';

        const activeShadows = state.crew.shadows?.active || [];
        const shadowText = activeShadows.length > 0
            ? `Shadows: ${activeShadows.map(s =>
                `${SHADOW_TYPE_LABELS[s.type] || s.type}${s.count > 1 ? ` ×${s.count}` : ''}`
            ).join(', ')}`
            : null;

        const lines = [
            `Turn ${encounter.turn} · ${encounter.status}`,
            `Weasels: ${state.crew.weasels.active}/${state.crew.weasels.max}`,
            ...(shadowText ? [shadowText] : [])
        ];

        const journey = state.currentJourney;

        if (journey) {
            lines.push(
                `Journey paused toward ${journey.destinationLabel}: ` +
                `${journey.completedSegments}/${journey.totalSegments} segments.`
            );
        }

        return lines.join('   •   ');
    }

    const combatSelections = {
        qtik: 'fire_melee',
        tansy: 'visor',
        target: null,
        raiseShadowId: null,
        unfuseShadowId: null
    };

    let aethermoorCombatBusy = false;
    let aethermoorCombatRefreshTimer = null;
    let aethermoorCampaignRefreshTimer = null;
    let aethermoorCampaignRefreshBusy = false;
    let aethermoorCampaignViewKey = null;
    let aethermoorCharacterSheetViewKey = null;
    let aethermoorCombatViewKey = null;
    let aethermoorCombatLogEntries = [];
    let aethermoorCombatLogEncounterId = null;

    function appendCombatLogRound(encounterId, roundText) {
        if (!encounterId) return;
        if (aethermoorCombatLogEncounterId !== encounterId) {
            aethermoorCombatLogEncounterId = encounterId;
            aethermoorCombatLogEntries = [];
        }
        aethermoorCombatLogEntries.unshift(roundText);
    }

    function getCombatLogText(encounterId) {
        if (
            !encounterId ||
            encounterId !== aethermoorCombatLogEncounterId ||
            aethermoorCombatLogEntries.length === 0
        ) {
            return '';
        }
        return aethermoorCombatLogEntries.join('\n────────────────────────────────────────\n');
    }

    async function copyAethermoorStatus() {
        const state = getContext().chatMetadata?.[AETHERMOOR_METADATA_KEY]?.state;
        assert(state?.crew, 'No saved crew status to copy');
        const text = aethermoorStatusReadouts(state).map(r => r.text).join(' | ');
        await copyTextToClipboard(text, 'Could not copy crew status');
        toastr.info('Crew status copied.', 'Aethermoor');
    }

    function updateAethermoorStatusStrip(state) {
        updateAethermoorQueuedMoveBar();

        const strip = aethermoorPanelElement?.querySelector('.aethermoor-status-strip');
        if (!strip) return;

        if (!state?.crew) {
            strip.hidden = true;
            strip.replaceChildren();
            return;
        }

        const items = aethermoorStatusReadouts(state).map(r =>
            el('span', { dataset: { stat: r.key }, text: r.text })
        );
        const copy = el('button', {
            type: 'button',
            className: 'aethermoor-status-copy',
            text: 'Copy',
            title: 'Copy level, XP, HP, and silver',
            onClick: () => {
                void copyAethermoorStatus().catch(error => {
                    toastr.error(error instanceof Error ? error.message : String(error), 'Aethermoor');
                });
            }
        });

        strip.replaceChildren(...items, copy);
        strip.hidden = false;
        const settlementAvailable = Boolean(freeZoneSettlement(state));
        const shopsTab = aethermoorPanelElement?.querySelector('.aethermoor-tab[data-tab="shops"]');
        if (shopsTab) {
            shopsTab.disabled = !settlementAvailable;
            shopsTab.title = settlementAvailable ? 'Open settlement shops' : 'Shops are available at a free settlement';
        }
        const aetherNetTab = aethermoorPanelElement?.querySelector('.aethermoor-tab[data-tab="aethernet"]');
        if (aetherNetTab) {
            aetherNetTab.disabled = !settlementAvailable;
            aetherNetTab.title = settlementAvailable ? 'Open Aether-Net Trade-Stream' : 'Aether-Net is available at a free settlement';
        }
    }

    function markCombatViewRendered(snapshot) {
        aethermoorCombatViewKey = {
            metadata: getContext().chatMetadata,
            revision: snapshot.revision
        };
        updateAethermoorStatusStrip(snapshot.state);
    }

    function markCampaignViewRendered(snapshot) {
        aethermoorCampaignViewKey = {
            metadata: getContext().chatMetadata,
            revision: snapshot.revision
        };
        updateAethermoorStatusStrip(snapshot.state);
    }

    function potionOptionsFor(state) {
        return (state.inventory?.consumables || [])
            .filter(entry =>
                entry &&
                entry.quantity > 0 &&
                consumableDefinition(entry.id)
            )
            .map(entry => ({
                value: entry.id,
                label: consumableDisplayName(entry),
                detail: `${entry.quantity} in stock`
            }));
    }

    function ensurePotionSelection(owner, state) {
        const key = owner === 'qtik' ? 'qtikItem' : 'tansyItem';
        const options = potionOptionsFor(state);

        if (!options.some(option => option.value === combatSelections[key])) {
            combatSelections[key] = options[0]?.value || null;
        }

        return options;
    }

    function shadowUiUnlocked(state) {
        return (
            (state?.crew?.level || 1) >= SHADOW_UNLOCK_LEVEL ||
            (state?.crew?.shadows?.deck?.length || 0) > 0 ||
            (state?.crew?.shadows?.active?.length || 0) > 0 ||
            (state?.pendingShadowImprints?.imprints?.length || 0) > 0
        );
    }

    function qtikCombatOptionsFor(state) {
        const maxStuns = qtikMaxStunCharges(state?.crew?.level);
        const maxIcePatches = qtikMaxIcePatchCharges(state?.crew);
        if (maxStuns <= 1 && maxIcePatches <= 1) return QTIK_COMBAT_OPTIONS;

        const inCombat = state?.encounter?.status === 'active';
        const used = state?.encounter?.used || {};
        const stunUsed = Number.isInteger(used.stunCount)
            ? used.stunCount
            : (used.stun ? 1 : 0);
        const icePatchUsed = Number.isInteger(used.icePatchCount)
            ? used.icePatchCount
            : (used.icePatch ? 1 : 0);

        return QTIK_COMBAT_OPTIONS.map(option => {
            if (option.value === 'stun' && maxStuns > 1) {
                const remaining = Math.max(0, maxStuns - stunUsed);
                return {
                    ...option,
                    detail: inCombat ? `${remaining}/${maxStuns} left` : `${maxStuns}/fight`
                };
            }
            if (option.value === 'ice_patch' && maxIcePatches > 1) {
                const remaining = Math.max(0, maxIcePatches - icePatchUsed);
                return {
                    ...option,
                    detail: inCombat ? `${remaining}/${maxIcePatches} left` : `${maxIcePatches}/fight`
                };
            }
            return option;
        });
    }

    function tansyCombatOptionsFor(state) {
        if (shadowUiUnlocked(state)) return TANSY_COMBAT_OPTIONS;
        return TANSY_COMBAT_OPTIONS.filter(
            option => option.value !== 'raise_shadow' && option.value !== 'unfuse_shadow'
        );
    }

    function raiseShadowOptionsFor(state) {
        const crew = state?.crew;
        if (!crew) return [];
        const deck = crew.shadows?.deck || [];
        const active = crew.shadows?.active || [];
        const totalSlots = 3 + Math.floor((crew.level || 1) / 2);
        const usedShadowSlots = active.reduce((sum, s) => sum + 3 * s.count, 0);
        const looseCapacity = totalSlots - usedShadowSlots;

        if (looseCapacity < 3) return [];

        const options = [];
        for (const entry of deck) {
            const activeEntry = active.find(s => s.id === entry.id);
            if (entry.type !== 'archer' && activeEntry) continue;
            const currentCount = activeEntry ? activeEntry.count : 0;
            const nextCount = currentCount + 1;
            const tier = shadowTierFromLevel(entry.sourceMobLevel);

            options.push({
                value: entry.id,
                shadowId: entry.id,
                type: entry.type,
                nextCount,
                label: entry.type === 'archer' && currentCount > 0
                    ? `+1 ${SHADOW_TYPE_LABELS.archer}`
                    : (SHADOW_TYPE_LABELS[entry.type] || entry.type),
                detail: entry.type === 'archer'
                    ? `${currentCount} → ${nextCount} · 3 slots`
                    : `T${tier} · 3 slots`,
                summary: shadowSummaryText(entry.type, tier)
            });
        }
        return options;
    }

    function unfuseShadowOptionsFor(state) {
        const active = state?.crew?.shadows?.active || [];
        return active.map(entry => {
            const tier = shadowTierFromLevel(entry.sourceMobLevel);
            return {
                value: entry.id,
                shadowId: entry.id,
                type: entry.type,
                label: entry.type === 'archer' && entry.count > 1
                    ? `−1 ${SHADOW_TYPE_LABELS.archer}`
                    : (SHADOW_TYPE_LABELS[entry.type] || entry.type),
                detail: entry.type === 'archer'
                    ? `${entry.count} → ${entry.count - 1} · +3 weasels`
                    : 'Unfuse · +3 weasels',
                summary: shadowSummaryText(entry.type, tier)
            };
        });
    }

    function makeShadowActionChoiceGroup(mode, state, onChange) {
        const isRaise = mode === 'raise';
        const key = isRaise ? 'raiseShadowId' : 'unfuseShadowId';
        const options = isRaise ? raiseShadowOptionsFor(state) : unfuseShadowOptionsFor(state);

        if (!options.some(option => option.value === combatSelections[key])) {
            combatSelections[key] = options[0]?.value || null;
        }

        const group = makeChoiceGroup(
            isRaise ? 'Fuse shadow (3 slots · uses Tansy’s turn)' : 'Unfuse shadow (+3 loose weasels · uses Tansy’s turn)',
            key,
            options,
            combatSelections[key],
            value => {
                combatSelections[key] = value;
                if (typeof onChange === 'function') onChange();
            }
        );

        for (const button of group.querySelectorAll('.aethermoor-combat-choice')) {
            const opt = options.find(entry => entry.value === button.dataset.value);
            if (opt?.summary) button.title = opt.summary;
        }

        if (options.length === 0) {
            group.appendChild(el('div', {
                className: 'aethermoor-combat-choice-detail',
                text: isRaise ? 'No eligible shadows or slots available.' : 'No active shadows to unfuse.'
            }));
        }
        return group;
    }

    function makePotionChoiceGroup(owner, state, onChange = null) {
        const isQtik = owner === 'qtik';
        const key = isQtik ? 'qtikItem' : 'tansyItem';
        const uses = normalizeEncounterPotionUses(state.encounter);
        const options = ensurePotionSelection(owner, state);

        const group = makeChoiceGroup(
            `${isQtik ? "Q'tik" : 'Tansy'} potion (${4 - uses[owner]} uses left)`,
            key,
            options,
            combatSelections[key],
            value => {
                combatSelections[key] = value;
                if (typeof onChange === 'function') onChange();
            }
        );

        if (options.length === 0) {
            group.appendChild(el('div', { className: 'aethermoor-combat-choice-detail', text: 'No potions available.' }));
        }
        return group;
    }

    function updateCombatAbilityButtons(panel, state) {
        const used = state.encounter?.used || {};
        const maxStuns = qtikMaxStunCharges(state.crew?.level);
        const stunUsed = Number.isInteger(used.stunCount)
            ? used.stunCount
            : (used.stun ? 1 : 0);
        const stunExhausted = stunUsed >= maxStuns || (maxStuns === 1 && Boolean(used.stun));
        const maxIcePatches = qtikMaxIcePatchCharges(state.crew);
        const icePatchUsed = Number.isInteger(used.icePatchCount)
            ? used.icePatchCount
            : (used.icePatch ? 1 : 0);
        const icePatchExhausted = icePatchUsed >= maxIcePatches || (maxIcePatches === 1 && Boolean(used.icePatch));
        const potionUses = normalizeEncounterPotionUses(state.encounter);
        const hasPotions = potionOptionsFor(state).length > 0;
        const canRaiseShadow = raiseShadowOptionsFor(state).length > 0;
        const canUnfuseShadow = unfuseShadowOptionsFor(state).length > 0;

        if (combatSelections.qtik === 'frost_stomp') combatSelections.qtik = 'fire_melee';
        if (stunExhausted && combatSelections.qtik === 'stun') combatSelections.qtik = 'fire_melee';
        if (icePatchExhausted && combatSelections.qtik === 'ice_patch') combatSelections.qtik = 'fire_melee';
        if (used.surge && combatSelections.tansy === 'surge') combatSelections.tansy = 'visor';
        if ((!hasPotions || potionUses.qtik >= 4) && combatSelections.qtik === 'drink') combatSelections.qtik = 'fire_melee';
        if ((!hasPotions || potionUses.tansy >= 4) && combatSelections.tansy === 'drink') combatSelections.tansy = 'visor';
        if (!canRaiseShadow && combatSelections.tansy === 'raise_shadow') combatSelections.tansy = 'visor';
        if (!canUnfuseShadow && combatSelections.tansy === 'unfuse_shadow') combatSelections.tansy = 'visor';

        for (const button of panel.querySelectorAll(
            '.aethermoor-combat-choice[data-group="qtik"], ' +
            '.aethermoor-combat-choice[data-group="tansy"]'
        )) {
            const group = button.dataset.group;
            const value = button.dataset.value;

            const exhausted =
                (group === 'qtik' && value === 'stun' && stunExhausted) ||
                (group === 'qtik' && value === 'ice_patch' && icePatchExhausted) ||
                (group === 'tansy' && value === 'surge' && used.surge) ||
                (group === 'qtik' && value === 'drink' && (!hasPotions || potionUses.qtik >= 4)) ||
                (group === 'tansy' && value === 'drink' && (!hasPotions || potionUses.tansy >= 4)) ||
                (group === 'tansy' && value === 'raise_shadow' && !canRaiseShadow) ||
                (group === 'tansy' && value === 'unfuse_shadow' && !canUnfuseShadow);

            const exhaustedReason = exhausted
                ? value === 'drink'
                    ? (!hasPotions
                        ? 'No potions in stock'
                        : 'This character has used four potions this encounter')
                    : value === 'raise_shadow'
                        ? 'No bound shadow can be fused right now (need an unbound role or 3 free/weasel slots)'
                        : value === 'unfuse_shadow'
                            ? 'No active shadows to unfuse'
                            : value === 'stun' && maxStuns > 1
                                ? `Already used ${maxStuns} times in this encounter`
                                : value === 'ice_patch' && maxIcePatches > 1
                                    ? `Already used ${maxIcePatches} times in this encounter`
                                    : 'Already used in this encounter'
                : '';

            button.disabled = false;
            button.setAttribute('aria-disabled', String(Boolean(exhausted)));
            button.dataset.exhausted = exhausted ? 'true' : 'false';
            button.dataset.exhaustedReason = exhaustedReason;
            button.title = exhaustedReason;
            button.setAttribute('aria-pressed', String(!exhausted && combatSelections[group] === value));
        }
    }

    function registerAethermoorCombatAutoRefresh() {
        if (aethermoorCombatRefreshTimer !== null) return;

        aethermoorCombatRefreshTimer = setInterval(() => {
            if (aethermoorCombatBusy) return;

            const tabVisible = Boolean(
                aethermoorPanelOpen &&
                !aethermoorPanelElement?.hidden &&
                aethermoorActiveTab === 'combat' &&
                aethermoorTabViews?.combat
            );
            const windowVisible = Boolean(document.getElementById('aethermoor_combat_window'));
            if (!tabVisible && !windowVisible) return;

            const metadata = getContext().chatMetadata;
            const stored = metadata?.[AETHERMOOR_METADATA_KEY];

            if (!stored?.state) return;

            if (
                aethermoorCombatViewKey?.metadata === metadata &&
                aethermoorCombatViewKey?.revision === stored.revision
            ) {
                return;
            }

            aethermoorCombatBusy = true;

            const tasks = [];
            if (windowVisible) tasks.push(openAethermoorCombatWindow(true));
            if (tabVisible) tasks.push(openCombatPanel(aethermoorTabViews.combat));

            Promise.all(tasks)
                .catch(error => {
                    reportAethermoorError(error, 'Combat view refresh failed');
                })
                .finally(() => {
                    aethermoorCombatBusy = false;
                });
        }, 500);
    }
    function registerAethermoorCampaignAutoRefresh() {
        if (aethermoorCampaignRefreshTimer !== null) return;

        aethermoorCampaignRefreshTimer = setInterval(() => {
            const sheet = document.getElementById(
                'aethermoor_charsheet_window'
            );

            const panelNeedsRefresh =
                aethermoorPanelOpen &&
                !aethermoorPanelElement?.hidden &&
                [
                    'world',
                    'inventory',
                    'shops',
                    'achievements',
                    'aethernet'
                ].includes(aethermoorActiveTab) &&
                Boolean(aethermoorTabViews);

            const sheetNeedsRefresh = Boolean(sheet);

            if (
                (!panelNeedsRefresh && !sheetNeedsRefresh) ||
                aethermoorCampaignRefreshBusy
            ) {
                return;
            }

            const metadata = getContext().chatMetadata;
            const stored = metadata?.[AETHERMOOR_METADATA_KEY];

            if (!stored?.state) return;

            const panelIsCurrent =
                !panelNeedsRefresh ||
                (
                    aethermoorCampaignViewKey?.metadata === metadata &&
                    aethermoorCampaignViewKey?.revision === stored.revision
                );

            const sheetIsCurrent =
                !sheetNeedsRefresh ||
                (
                    aethermoorCharacterSheetViewKey?.metadata === metadata &&
                    aethermoorCharacterSheetViewKey?.revision === stored.revision
                );

            if (panelIsCurrent && sheetIsCurrent) {
                return;
            }

            aethermoorCampaignRefreshBusy = true;

            const tasks = [];

            if (!panelIsCurrent) {
                const host = aethermoorTabViews[aethermoorActiveTab];

                const refresh =
                    aethermoorActiveTab === 'inventory'
                        ? renderInventoryTab(host)
                        : aethermoorActiveTab === 'shops'
                            ? renderShopsTab(host)
                            : aethermoorActiveTab === 'achievements'
                                ? renderAchievementsTab(host)
                                : aethermoorActiveTab === 'aethernet'
                                    ? renderAetherNetTab(host)
                                    : renderWorldTab(host);

                tasks.push(refresh);
            }

            if (!sheetIsCurrent && sheet?.isConnected) {
                tasks.push(
                    openAethermoorCharacterSheetWindow(true)
                );
            }

            Promise.all(tasks)
                .catch(error => {
                    reportAethermoorError(
                        error,
                        'Campaign view refresh failed'
                    );
                })
                .finally(() => {
                    aethermoorCampaignRefreshBusy = false;
                });
        }, 500);
    }

    function makeChoiceGroup(label, groupName, options, selectedValue, onSelect) {
        const choices = el('div', { className: 'aethermoor-combat-choices' });

        for (const option of options) {
            const button = el('button', {
                type: 'button',
                className: 'aethermoor-combat-choice',
                dataset: { group: groupName, value: option.value },
                attrs: { 'aria-pressed': String(option.value === selectedValue) },
                onClick: () => {
                    if (button.getAttribute('aria-disabled') === 'true') return;
                    onSelect(option.value);
                    for (const sibling of choices.querySelectorAll('button')) {
                        sibling.setAttribute('aria-pressed', String(sibling === button));
                    }
                }
            },
                el('span', { className: 'aethermoor-combat-choice-title', text: option.label }),
                option.detail && el('span', { className: 'aethermoor-combat-choice-detail', text: option.detail }),
                option.telegraph && el('span', { className: 'aethermoor-combat-choice-telegraph', text: `[${option.telegraph}]` })
            );
            choices.appendChild(button);
        }

        return el('fieldset', { className: 'aethermoor-combat-choice-group' },
            el('legend', { text: label }),
            choices
        );
    }

    function combatActionLabel(group, value) {
        const list = group === 'qtik' ? QTIK_COMBAT_OPTIONS : TANSY_COMBAT_OPTIONS;
        return list.find(option => option.value === value)?.label || value;
    }

    function formatCombatComboPreview(state, qtikAction, tansyAction, targetId) {
        let crew = state.crew;
        if (tansyAction === 'raise_shadow' && combatSelections.raiseShadowId) {
            const opt = raiseShadowOptionsFor(state).find(
                entry => entry.value === combatSelections.raiseShadowId
            );
            if (opt) {
                try {
                    crew = resolveShadowDeckAction({
                        action: 'activate',
                        shadowId: opt.shadowId,
                        count: opt.nextCount,
                        state: { crew: clone(state.crew) }
                    }).state.crew;
                } catch (_error) {
                    crew = state.crew;
                }
            }
        } else if (tansyAction === 'unfuse_shadow' && combatSelections.unfuseShadowId) {
            try {
                crew = resolveShadowDeckAction({
                    action: 'deactivate',
                    shadowId: combatSelections.unfuseShadowId,
                    count: 1,
                    state: { crew: clone(state.crew) }
                }).state.crew;
            } catch (_error) {
                crew = state.crew;
            }
        }

        const encounter = state.encounter?.status === 'active'
            ? state.encounter
            : null;
        const stats = derived(crew);
        const shadows = shadowMechanics(crew);
        const activeWeasels = tansyAction === 'surge'
            ? Math.max(0, 3 + Math.floor(crew.level / 2) - shadows.slots)
            : crew.weasels.active;

        const qtikDown = crew.qtik.hp === 0;
        const tansyDown = crew.tansy.hp === 0;

        if (tansyDown && qtikAction === 'bodyguard') {
            const thorns = equippedTrinket(crew, 'qtik')?.trinket?.id === 'thorns_ward';
            return 'Bodyguard: 0 direct damage. Q’tik holds position.' +
                (thorns ? ' Thorns Ward can still retaliate.' : '');
        }

        const baseAndGearAttack = stats.atk - 2 * crew.weasels.active - shadows.attack;
        const summonMult = tansyAction === 'vitals' ? 2 : 1;
        const looseWeaselAtk = tansyAction === 'recall' ? 0 : 2 * activeWeasels * summonMult;
        const activeShadowAtk =
            (shadows.attack - shadows.archerAttack) +
            shadows.archerAttack * summonMult;
        const qtikBasePenalty = (qtikAction === 'bodyguard' || qtikDown) ? 2 * crew.level : 0;

        const unpenalizedAtk = tansyDown
            ? (qtikAction === 'bodyguard' ? 0 : 2 * crew.level + achievementBonuses(crew).atk)
            : Math.max(
                0,
                (tansyAction === 'recall'
                    ? baseAndGearAttack + activeShadowAtk
                    : baseAndGearAttack + looseWeaselAtk + activeShadowAtk) -
                    qtikBasePenalty
            );

        const livingFoes = (encounter?.foes || []).filter(foe => foe.hp > 0);
        const target = livingFoes.find(foe => foe.id === targetId) || livingFoes[0] || null;
        const targetIndex = target ? encounter.foes.indexOf(target) : -1;
        const targetLabel = target ? combatFoeLabel(target, targetIndex) : null;
        const cleansingSelected = Boolean(
            (!qtikDown &&
                qtikAction === 'drink' &&
                combatSelections.qtikItem === 'cleansing_tonic') ||
            (!tansyDown &&
                tansyAction === 'drink' &&
                combatSelections.tansyItem === 'cleansing_tonic')
        );

        const hexPenalty = encounter && !cleansingSelected
            ? Object.entries(encounter.hexStacks || {}).reduce(
                (total, [id, stacks]) => {
                    const hexer = livingFoes.find(foe => foe.id === id && foe.role === 'hexer');
                    return total + (hexer ? 2 * enemyTier(hexer.level) * Number(stacks) : 0);
                },
                0
            )
            : 0;
        const passivePenalty = encounter && !cleansingSelected
            ? passiveAttackPenalty(encounter)
            : 0;

        const effectiveAtk = Math.max(
            0,
            unpenalizedAtk - hexPenalty - passivePenalty
        );

        const buffer = encounter?.bufferId
            ? livingFoes.find(foe => foe.id === encounter.bufferId && foe.role === 'buffer')
            : null;
        const bufferBonus = buffer ? 3 * enemyTier(buffer.level) : 0;

        const tansyTrinket = tansyDown ? null : equippedTrinket(crew, 'tansy');
        const trinketId = tansyTrinket?.trinket?.id || null;
        const trinketPower = tansyTrinket
            ? trinketBudget(tansyTrinket, stats.luk, crew.level)
            : 0;

        let targetDef = 0;
        if (target) {
            // Forecast assumes the selected Stun reaches its target.
            // Guard interception is separately identified in the UI.
            const stunSelected = !qtikDown && qtikAction === 'stun';
            const telegraphBonus = stunSelected
                ? 0
                : Number(telegraphEffects(target)?.defenseBonus || 0);

            const stunReduction = stunSelected
                ? 4 * enemyTier(target.level)
                : 0;

            const fireShred = !qtikDown && qtikAction === 'fire_melee'
                ? Math.max(2, 2 * enemyTier(target.level))
                : 0;

            const hexStrip = tansyDown ? 0 : shadows.hexStrip;

            targetDef = Math.max(
                0,
                target.def + bufferBonus + telegraphBonus -
                stunReduction - fireShred - hexStrip
            );
        }

        const fireDmg = qtikAction === 'fire_melee'
            ? Math.max(3, Math.floor((tansyDown ? unpenalizedAtk : stats.atk) / 5))
            : 0;
        const vitalsBonus = tansyAction === 'vitals'
            ? Math.min(targetDef, Math.floor((activeWeasels + shadows.slots) / 2))
            : 0;
        // Legacy Exposed bonuses no longer contribute damage.
        const exposed = 0;
        const menderTurnDrain = !tansyDown && shadows.menderDrain > 0

            ? shadows.menderDrain * 3
            : 0;

        const exposedNote =
            (menderTurnDrain > 0 ? ` · Mender +${menderTurnDrain} drain/heal` : '') +
            (exposed > 0 ? ` · +${exposed} Exposed` : '');

        let trinketNote = '';
        if (trinketId === 'magpie_fang') {
            const equipLv = zoneEquipmentLevel(state, encounter?.zone ?? state.zone);
            const profile = magpieSalvageProfile(tansyTrinket, stats.luk, equipLv);
            trinketNote = ` · Magpie's Fang: +${profile.packRate.toFixed(1)}%/pack (${profile.rareChance}% Rare)`;
        } else if (trinketId === 'umbral_ward') {

            trinketNote = activeWeasels > 0
                ? ` · Umbral Ward: absorbs ${trinketPower} (1 weasel)`
                : ' · Umbral Ward: no loose weasels';
        }

        const qLabel = qtikDown ? "Q'tik Down" : combatActionLabel('qtik', qtikAction);
        const tLabel = tansyDown ? 'Tansy Down' : combatActionLabel('tansy', tansyAction);
        const isAoE = tansyAction === 'overrun';

        if (isAoE) {
            const aoeFactor = 0.6;
            const baseAoE = Math.max(0, Math.floor((effectiveAtk - targetDef) * aoeFactor));
            const stunnedPreviewId = qtikAction === 'stun' ? target?.id : null;
            const bruteCoverPreview =
                qtikAction !== 'ice_patch' &&
                livingFoes.some(foe => foe.role === 'brute' && foe.id !== stunnedPreviewId) &&
                livingFoes.some(foe => foe.role !== 'brute');
            const targetCovered =
                bruteCoverPreview &&
                target &&
                target.role !== 'brute';

            const primaryBonus = fireDmg + vitalsBonus;
            const rawMinEx = baseAoE + 2 + primaryBonus;
            const rawMaxEx = baseAoE + 6 + primaryBonus;
            const minEx = Math.max(1, targetCovered ? Math.floor(rawMinEx * 0.5) : rawMinEx);
            const maxEx = Math.max(1, targetCovered ? Math.floor(rawMaxEx * 0.5) : rawMaxEx);
            const firstMin = Math.max(
                1,
                targetCovered
                    ? Math.floor((rawMinEx + exposed) * 0.5)
                    : rawMinEx + exposed
            );
            const firstMax = Math.max(
                1,
                targetCovered
                    ? Math.floor((rawMaxEx + exposed) * 0.5)
                    : rawMaxEx + exposed
            );

            const turnMin = firstMin + minEx * 2;
            const turnMax = firstMax + maxEx * 2;
            const foeScope =

                (livingFoes.length > 1 ? ` · AoE hits all ${livingFoes.length} foes` : '') +
                (bruteCoverPreview ? ' · Brute Cover (−50% backline)' : '');

            return `Combo (${qLabel} + ${tLabel} vs ${targetLabel || 'target'}): ` +
                `~${turnMin}–${turnMax} turn (~${minEx}–${maxEx}/exch ×3${foeScope}${trinketNote}${exposedNote})`;
        }

        const minEx = Math.max(1, effectiveAtk - targetDef + 2 + vitalsBonus) + fireDmg;
        const maxEx = Math.max(1, effectiveAtk - targetDef + 6 + vitalsBonus) + fireDmg;
        const turnMin = minEx * 3 + exposed;
        const turnMax = maxEx * 3 + exposed;

        return `Combo (${qLabel} + ${tLabel} vs ${targetLabel || 'target'}): ` +
            `~${turnMin}–${turnMax} turn (~${minEx}–${maxEx}/exch ×3${trinketNote}${exposedNote})`;
    }

    function combatAbilityDescriptions(state) {
        const crew = state.crew;
        const stats = derived(crew);
        const shadows = shadowMechanics(crew);
        const summons = crew.weasels.active + shadows.slots;
        const fire = Math.max(3, Math.floor(stats.atk / 5));
        const vitalsPierce = Math.floor(summons / 2);
        const qtikAwakened = (crew.level || 1) >= QTIK_AWAKENING_LEVEL;
        const maxStuns = qtikMaxStunCharges(crew.level);
        const maxIcePatches = qtikMaxIcePatchCharges(crew);

        const descriptions = {
            qtik: {
                fire_melee:
                    `Adds ${fire} Frost damage per exchange at current strength. ` +
                    'Attack-reducing afflictions do not weaken this bonus. ' +
                    'Reduces the target’s DEF by 2 per enemy tier for the turn. ' +
                    'Spiked Carapace can reflect Q’tik’s personal damage.',
                bodyguard:
                    `Hunkers down to protect Tansy: ${
                        qtikAwakened
                            ? 'intercepts 100% of the first Skirmisher’s shot each exchange and redirects 50% of any additional Skirmishers onto Q’tik'
                            : `redirects 50% of all Skirmisher damage onto Q’tik (Lv ${QTIK_AWAKENING_LEVEL}: intercepts 1st Skirmisher 100%)`
                    }, completely blocks Sweeping Cleave splash to Tansy, ` +
                    `adds +${Math.max(2, Math.floor(stats.def / 3))} frontline DEF, ` +
                    'and reduces Base Bleed by 1 (min 1). Forfeits Q’tik’s personal attack ' +
                    'this turn (and takes no Carapace reflection).',
                stun:
                    `${maxStuns > 1 ? `Up to ${maxStuns} times per encounter (First Awakening).` : `Once per encounter (2/encounter at Lv ${QTIK_AWAKENING_LEVEL}).`} ` +
                    'The stunned foe loses its first ' +
                    'exchange response and has DEF reduced by 4 × its Tier ' +
                    'for the turn. Cancels its current Elite/Boss telegraph. ' +
                    'A guarding Brute may intercept. A stunned Brute loses ' +
                    'Guard and Overrun Cover for the entire turn, even after ' +
                    'it resumes attacking on Exchange 2.',

                ice_patch:
                    `${maxIcePatches > 1 ? `Up to ${maxIcePatches} times per encounter (Permafrost Seal).` : 'Once per encounter.'} ` +
                    'Freezes the floor: knocks down every foe on Exchange 1 (guaranteed miss ' +
                    'and specialist interrupt) and strips Brute Guard & AoE Cover for the whole turn. ' +
                    'Enemies roll normally on Exchanges 2–3' +
                    (maxIcePatches > 1 ? ' (Permafrost Seal suppresses enemy roll-6 spikes on Ex2–3).' : '.'),
                drink:
                    'Consume a potion or cleansing tonic from shared inventory. ' +
                    'Limited to four uses per character per encounter. ' +
                    'Healing or cleansing occurs before exchanges. Ordinary ' +
                    'attacks continue without Ice Melee or Bodyguard bonuses.'

            },
            tansy: {
                visor:
                    'Tansy identifies openings and coordinates the entire crew’s assault. ' +
                    'Bypasses Brute Guard for both Q’tik and Tansy, including ' +
                    'Ice Melee and Stun, throughout the turn. ' +
                    'Guarantees disruption of the selected specialist action ' +
                    'or Elite/Boss passive application on its first eligible ' +
                    'response, then disrupts on enemy rolls 2–4. ' +
                    'Does not cancel telegraphs or increase attack damage.',

                vitals:
                    'Doubles loose-weasel and Shadow-Skirmisher attack contributions. ' +
                    'On rolls 2–6, ' +
                    `pierces up to ${vitalsPierce} target DEF based on current summons.`,
                overrun:
                    'Simultaneous swarm attack against every living opponent. ' +
                    'Deals 60% of ATK minus target DEF, plus the attack roll ' +
                    'on connecting strikes. An unstunned Bruiser halves damage ' +
                    'against protected allies for that exchange unless Ice Patch ' +
                    'is active. Excess damage transfers to the weakest survivors.',
                recall:
                    'Withdraws loose Shadow-Weasels from the attack and protects ' +
                    'them from Carapace and Sweeping Cleave destruction. ' +
                    'All fused Shadows remain active. Does not block Cleave ' +
                    'splash against Tansy or Carapace reflection against Q’tik.',
                surge:
                    'Once per encounter. Immediately refills all available ' +
                    'loose-weasel slots before exchanges, preserving Shadows. ' +
                    `Separately, Swarm Momentum restores up to ${
                        1 + Math.floor(
                            (3 + Math.floor(crew.level / 2) - shadows.slots) / 4
                        )
                    } missing loose weasels after each full three-exchange ` +
                    'turn while both protagonists and a foe survive.',
                drink:
                    'Consume a potion or cleansing tonic from shared inventory. ' +
                    'Limited to four uses per character per encounter. ' +
                    'Replaces Tansy’s chosen command for the turn. Her summons continue attacking normally.',

                raise_shadow:
                    'Fuses 3 summon slots (consuming loose weasels if needed) to ' +
                    'summon a bound Shadow from your deck before this turn’s exchanges. ' +
                    'Shadow-Skirmisher can stack; Mender, Hexer, and Warder are 1 active each.',
                unfuse_shadow:
                    'Unfuses an active Shadow (1 copy at a time for Shadow-Skirmisher) ' +
                    'before this turn’s exchanges, immediately restoring 3 loose ' +
                    'Shadow-Weasels for maximum swarm damage.'
            }
        };

        return descriptions;
    }

    function updateCombatTooltips(host, state) {
        const descriptions = combatAbilityDescriptions(state);

        for (const button of host.querySelectorAll(
            '.aethermoor-combat-choice[data-group="qtik"], ' +
            '.aethermoor-combat-choice[data-group="tansy"]'
        )) {
            const group = button.dataset.group;
            const value = button.dataset.value;
            const description = descriptions[group]?.[value];
            if (!description) continue;

            const prefix =
                button.dataset.exhausted === 'true'
                    ? `Unavailable: ${button.dataset.exhaustedReason || 'already used to its limit'}.\n\n`
                    : '';

            button.title = `${prefix}${description}`;
        }

        for (const button of host.querySelectorAll(
            '.aethermoor-combat-choice[data-group="qtikItem"], ' +
            '.aethermoor-combat-choice[data-group="tansyItem"]'
        )) {
            const item = consumableDefinition(button.dataset.value);
            if (!item) continue;

            button.title = item.heal
                ? `Restores up to ${item.heal} HP, capped at maximum HP.`
                : 'Clears all Crew Hex and Elite/Boss passive stacks. ' +
                  'Prevents new stacks throughout this turn’s three exchanges. ' +
                  'Does not prevent attacks or telegraph effects. ' +
                  'Counts against the drinker’s four-potion allowance. ' +
                  'One tonic protects both protagonists; two cannot stack. ' +
                  'Can be used preventively even with no current stacks.';
        }
    }

    function decorateAethermoorCombatControls(host, state) {
        updateCombatTooltips(host, state, { previewOnly: false });

        const encounter = state.encounter;
        if (encounter?.status !== 'active') return;

        const effects = [
            {
                key: 'armor_sunder',
                label: 'Armor Sunder',
                describe: (stacks, tier) =>
                    `−${2 * tier * stacks} frontline DEF (−${2 * tier} per stack).`
            },
            {
                key: 'grave_chill',
                label: 'Grave Chill',
                describe: (stacks, tier) =>
                    `−${2 * tier * stacks} regeneration per exchange ` +
                    `(−${2 * tier} per stack). Negative regeneration deals internal damage.`
            },
            {
                key: 'withering_lethargy',
                label: 'Withering Lethargy',
                describe: (stacks, tier) =>
                    `−${2 * tier * stacks} Crew ATK (−${2 * tier} per stack). ` +
                    'Effective attack is clamped to zero. Ice Melee bonus is unaffected.'
            },
            {
                key: 'serrated_bleed',
                label: 'Serrated Bleed',
                describe: (stacks, tier) =>
                    `+${tier * stacks} damage on successful frontline responses ` +
                    `(+${tier} per stack).`
            }
        ];

        const status = el('div', { className: 'aethermoor-ui-text', text: 'Active debuffs — Q’tik / Crew: ' });
        let found = false;

        function appendCounter(label, stacks, description) {
            if (found) status.append(' · ');
            status.appendChild(el('span', {
                text: `${label} ×${stacks}`,
                style: { color: '#ffd166' },
                title: description +
                    '\nApplied on eligible successful enemy responses: ' +
                    'normally 1 stack, 2 on enemy roll 6, plus any Wind-Up bonus. ' +
                    'Source-linked effects cease when their source dies.'
            }));
            found = true;
        }

        for (const foe of encounter.foes.filter(foe => foe.hp > 0)) {
            const definition = effects.find(effect => effect.key === foe.passive);
            const stacks = Number(foe.passiveStacks || 0);

            if (definition && stacks > 0) {
                appendCounter(definition.label, stacks, definition.describe(stacks, enemyTier(foe.level)));
            }

            const hexStacks = Number(encounter.hexStacks?.[foe.id] || 0);

            if (foe.role === 'hexer' && hexStacks > 0) {
                const penalty = 2 * enemyTier(foe.level) * hexStacks;
                appendCounter('Hex', hexStacks, `−${penalty} Crew ATK and frontline DEF from this Hexer.`);
            }
        }

        if (!found) status.append('None.');

        const qtikGroup = host.querySelector('[data-group="qtik"]')?.closest('fieldset');
        if (qtikGroup) qtikGroup.insertAdjacentElement('afterend', status);
    }

    const QTIK_COMBAT_OPTIONS = [
        { value: 'fire_melee', label: 'Ice Melee' },
        { value: 'bodyguard', label: 'Bodyguard' },
        { value: 'stun', label: 'Stun' },
        { value: 'ice_patch', label: 'Ice Patch' },
        { value: 'drink', label: 'Drink Potion' }
    ];

    const TANSY_COMBAT_OPTIONS = [
        { value: 'visor', label: 'Visor' },
        { value: 'vitals', label: 'Vitals' },
        { value: 'overrun', label: 'Overrun' },
        { value: 'recall', label: 'Recall' },
        { value: 'surge', label: 'Surge' },
        { value: 'drink', label: 'Drink Potion' },
        { value: 'raise_shadow', label: 'Raise Shadow' },
        { value: 'unfuse_shadow', label: 'Unfuse Shadow' }
    ];

    function appendOutOfCombatShadowFormation(inlineHost, state) {
        if (!shadowUiUnlocked(state)) return;

        const crew = state.crew;
        const deck = crew.shadows?.deck || [];
        const active = crew.shadows?.active || [];
        const totalSlots = 3 + Math.floor((crew.level || 1) / 2);
        const usedShadowSlots = active.reduce((sum, s) => sum + 3 * s.count, 0);
        const looseCapacity = Math.max(0, totalSlots - usedShadowSlots);
        const pendingCount = state.pendingShadowImprints?.imprints?.length || 0;

        const section = makeAethermoorSection(
            `SHADOW FORMATION · ${usedShadowSlots}/${totalSlots} SLOTS`,
            `Loose Shadow-Weasels: ${crew.weasels.active}/${looseCapacity} · ` +
                `Free / Fusable Slots: ${looseCapacity}\n` +
                'Fuse or unfuse Shadows freely outside active combat.',
            'shadow'
        );

        if (pendingCount > 0) {
            const openPending = makeAethermoorAction(
                `Bind Pending Shadow Imprints (${pendingCount})`,
                'quest',
                () => {
                    const existing = document.getElementById('aethermoor_shadow_imprint_popup');
                    if (existing) {
                        existing.querySelector('button[data-primary="true"]')?.focus();
                        return;
                    }
                    void showAethermoorShadowImprintPopup(
                        getContext().chatMetadata,
                        aethermoorContractNotificationEpoch,
                        false
                    );
                }
            );

            openPending.style.borderColor = '#7c3aed';
            openPending.style.color = '#e9d5ff';
            section.appendChild(openPending);
        }

        if (deck.length === 0) {
            section.appendChild(el('div', {
                className: 'aethermoor-ui-text',
                text: 'No shadow imprints bound yet. Defeat Skirmisher, Mender, Hexer, or Brute foes to bind imprints.'
            }));
            inlineHost.appendChild(section);
            return;
        }

        const runFormationAction = async (button, caseData, successText) => {
            button.disabled = true;
            try {
                const output = await runStoredMechanic({ cases: [caseData] });
                assert(
                    output?.ok === true && output.results?.[0]?.ok !== false,
                    output?.results?.[0]?.error || 'Shadow formation update failed'
                );
                toastr.info(successText, 'Aethermoor');
                if (document.getElementById('aethermoor_combat_window')) {
                    await openAethermoorCombatWindow(true);
                }
                if (
                    aethermoorPanelOpen &&
                    aethermoorActiveTab === 'combat' &&
                    aethermoorTabViews?.combat
                ) {
                    await openCombatPanel(aethermoorTabViews.combat);
                }
            } catch (error) {
                button.disabled = false;
                toastr.error(error instanceof Error ? error.message : String(error), 'Aethermoor');
            }
        };

        for (const entry of deck) {
            const activeEntry = active.find(s => s.id === entry.id);
            const activeCount = activeEntry ? activeEntry.count : 0;
            const tier = shadowTierFromLevel(entry.sourceMobLevel);
            const name = SHADOW_TYPE_LABELS[entry.type] || entry.type;
            const meta = entry.type === 'archer'
                ? `Lv ${entry.sourceMobLevel}`
                : `Lv ${entry.sourceMobLevel} · Tier ${tier}`;
            const statusBadge = activeCount > 1
                ? `Active ×${activeCount}`
                : activeCount === 1
                    ? 'Active'
                    : 'Inactive';

            const actionButtons = [];
            if (entry.type === 'archer') {
                const addBtn = el('button', {
                    type: 'button',
                    text: '+1 Fuse',
                    disabled: looseCapacity < 3,
                    title: looseCapacity < 3 ? 'Need 3 free/weasel slots to fuse another copy.' : 'Fuse 1 more Shadow-Skirmisher (3 slots)',
                    onClick: () => runFormationAction(
                        addBtn,
                        {
                            name: `ooc_fuse_${entry.id}`,
                            kind: 'shadows',
                            action: 'activate',
                            shadowId: entry.id,
                            count: activeCount + 1
                        },
                        `Fused ${name} (×${activeCount + 1}).`
                    )
                });
                const remBtn = el('button', {
                    type: 'button',
                    text: '−1 Unfuse',
                    disabled: activeCount <= 0,
                    onClick: () => runFormationAction(
                        remBtn,
                        {
                            name: `ooc_unfuse_${entry.id}`,
                            kind: 'shadows',
                            action: 'deactivate',
                            shadowId: entry.id,
                            count: 1
                        },
                        `Unfused 1 ${name} (+3 loose weasels).`
                    )
                });
                actionButtons.push(addBtn, remBtn);
            } else if (activeCount > 0) {
                const unfuseBtn = el('button', {
                    type: 'button',
                    text: 'Unfuse',
                    onClick: () => runFormationAction(
                        unfuseBtn,
                        {
                            name: `ooc_unfuse_${entry.id}`,
                            kind: 'shadows',
                            action: 'deactivate',
                            shadowId: entry.id,
                            count: 1
                        },
                        `Unfused ${name} (+3 loose weasels).`
                    )
                });
                actionButtons.push(unfuseBtn);
            } else {
                const fuseBtn = el('button', {
                    type: 'button',
                    text: 'Fuse',
                    disabled: looseCapacity < 3,
                    title: looseCapacity < 3 ? 'Need 3 free/weasel slots to fuse.' : `Fuse ${name} (3 slots)`,
                    onClick: () => runFormationAction(
                        fuseBtn,
                        {
                            name: `ooc_fuse_${entry.id}`,
                            kind: 'shadows',
                            action: 'activate',
                            shadowId: entry.id,
                            count: 1
                        },
                        `Fused ${name}.`
                    )
                });
                actionButtons.push(fuseBtn);
            }

            section.appendChild(el('div', { className: 'aethermoor-inventory-item' },
                el('div', { className: 'aethermoor-inventory-item-main' },
                    el('div', {
                        className: 'aethermoor-vendor-name',
                        style: { color: activeCount > 0 ? '#e9d5ff' : '#d0d7de' },
                        text: `${name} · ${meta} · ${statusBadge}`
                    }),
                    el('div', {
                        className: 'aethermoor-vendor-detail',
                        text: shadowSummaryText(entry.type, tier)
                    })
                ),
                el('div', { className: 'aethermoor-inventory-item-actions' }, actionButtons)
            ));
        }

        inlineHost.appendChild(section);
    }

    function appendCombatCommandPreview(inlineHost, state) {
        const currentStats = derived(state.crew);
        const controls = el('div', { className: 'aethermoor-combat-controls' },
            el('div', { className: 'aethermoor-ui-text', text: 'Commands locked outside active combat — hover for ability details.' }),
            makeChoiceGroup(`Q'tik (${state.crew.qtik.hp}/${currentStats.qtikMaxHp} HP)`, 'qtik', qtikCombatOptionsFor(state), null, () => {}),
            makeChoiceGroup(`Tansy (${state.crew.tansy.hp}/${currentStats.tansyMaxHp} HP)`, 'tansy', tansyCombatOptionsFor(state), null, () => {})
        );

        for (const button of controls.querySelectorAll('.aethermoor-combat-choice')) {
            button.setAttribute('aria-disabled', 'true');
            button.setAttribute('aria-pressed', 'false');
        }
        inlineHost.appendChild(controls);

        try {
            updateCombatTooltips(controls, state, { previewOnly: true });
        } catch (error) {
            console.warn('[Aethermoor] Combat preview tooltips failed', error);
        }
    }

    const BATTLE_COLORS = {
        damage: '#f87171',
        healing: '#4ade80',
        keystone: '#ffd166',
        shadow: '#c084fc',
        control: '#38bdf8',
        warning: '#fbbf24',
        muted: '#9caab8'
    };

    function battleMeter(hp, maxHp, color) {
        const percent = Math.max(0, Math.min(100, 100 * hp / Math.max(1, maxHp)));
        const meter = el('div', {
            className: 'am-battle-meter',
            attrs: {
                role: 'meter',
                'aria-label': 'Health remaining',
                'aria-valuemin': 0,
                'aria-valuemax': maxHp,
                'aria-valuenow': hp
            }
        }, el('div', { style: { width: `${percent}%` } }));
        meter.style.setProperty('--accent', color);
        return meter;
    }

    function battleEvent(label, value, color = BATTLE_COLORS.muted) {
        return el('div', { className: 'am-battle-event' },
            el('span', { text: label }),
            el('span', { text: value, style: { color, fontWeight: '700' } })
        );
    }

    function battleFoeName(foe, index) {
        return foe.identity || combatFoeLabel(foe, index);
    }

    function battlePenalties(encounter) {
        const totals = { atk: 0, def: 0, regen: 0, bleed: 0 };
        const entries = [];
        if (encounter?.status !== 'active') return { totals, entries };

        encounter.foes.forEach((foe, index) => {
            if (foe.hp <= 0) return;
            const tier = enemyTier(foe.level);
            const name = battleFoeName(foe, index);
            const add = (type, stacks) => {
                const def = COMBAT_AFFLICTIONS[type];
                if (!def || !stacks) return;
                const amount = stacks * tier * (type === 'serrated_bleed' ? 1 : 2);
                if (type === 'hex' || type === 'armor_sunder') totals.def += amount;
                if (type === 'hex' || type === 'withering_lethargy') totals.atk += amount;
                if (type === 'grave_chill') totals.regen += amount;
                if (type === 'serrated_bleed') totals.bleed += amount;
                entries.push({ name, def, type, stacks, amount });
            };
            add(foe.passive, Number(foe.passiveStacks || 0));
            if (foe.role === 'hexer') {
                add('hex', Number(encounter.hexStacks?.[foe.id] || 0));
            }
        });
        return { totals, entries };
    }

    function appendBattleCrew(host, state) {
        const crew = state.crew;
        const stats = derived(crew);
        const shadows = shadowMechanics(crew);
        const { totals, entries } = battlePenalties(state.encounter);
        const regen = stats.regen - totals.regen;
        const defense = Math.max(0, stats.def - totals.def);
        const attack = Math.max(0, stats.atk - totals.atk);
        const looseMax = 3 + Math.floor(crew.level / 2) - shadows.slots;

        const vitals = (name, hp, maxHp, accent, detail) => {
            const section = el('div', { className: 'am-battle-vitals' },
                el('div', { className: 'am-battle-line' },
                    el('b', { className: 'am-battle-name', text: name }),
                    el('b', {
                        style: { color: hp <= maxHp * 0.25 ? '#f87171' : accent },
                        text: hp > 0 ? `${hp}/${maxHp}` : 'DOWN'
                    })
                ),
                battleMeter(hp, maxHp, hp <= maxHp * 0.25 ? '#ef4444' : accent),
                el('div', { className: 'am-battle-meta', text: detail })
            );
            section.style.setProperty('--accent', accent);
            return section;
        };

        host.appendChild(el('div', { className: 'am-battle-crew' },
            vitals('Q’tik · HP', crew.qtik.hp, stats.qtikMaxHp, '#38bdf8',
                `DEF ${defense} · ${regen < 0 ? `Decay ${-regen}` : `Regen +${regen}`}`),
            vitals('Tansy · Veil', crew.tansy.hp, stats.tansyMaxHp, '#c084fc',
                `FIN ${stats.luk} · Weasels ${crew.weasels.active}/${looseMax}`)
        ));

        const active = (crew.shadows?.active || []).map(s =>
            `${SHADOW_TYPE_LABELS[s.type]}${s.count > 1 ? ` ×${s.count}` : ''}`
        );
        host.appendChild(el('div', {
            className: 'am-battle-meta',
            text: [
                `Crew ATK ${attack}`,
                `Level ${crew.level}`,
                ...active
            ].filter(Boolean).join(' · ')
        }));

        if (entries.length) {
            const box = el('div', { className: 'am-battle-effects' });
            for (const entry of entries) {
                const sign = entry.type === 'serrated_bleed' ? '+' : '−';
                const row = battleEvent(
                    `${entry.def.name} ×${entry.stacks}`,
                    `${sign}${entry.amount} ${entry.def.effect}`,
                    BATTLE_COLORS.warning
                );
                row.title = `${entry.name}\n${entry.def.description}`;
                box.appendChild(row);
            }
            if (regen < 0) {
                box.appendChild(el('div', {
                    className: 'am-battle-warning',
                    text: `Grave Rot: ${-regen} necrotic damage per regeneration tick.`
                }));
            }
            host.appendChild(box);
        }
    }

    function battleFoeInspection(foe) {
        const tier = enemyTier(foe.level);
        const passive = COMBAT_AFFLICTIONS[foe.passive];
        const telegraph = telegraphEffects(foe);
        const lines = [
            `ATK ${foe.atk} · Base DEF ${foe.def} · Tier ${tier}`
        ];
        const roleText = {
            brute: 'Guards other opponents against direct attacks and Stun. Reduces Overrun damage against protected allies.',
            archer: `Threatens the backline for ${3 * tier + foe.level} damage. A spike doubles that damage.`,
            mender: `Restores up to ${10 * tier} HP to a wounded ally while a Bruiser, Elite or Boss survives. Otherwise resorts to weak melee attacks.`,
            hexer: `Applies Hex, reducing crew ATK and frontline DEF by ${2 * tier} per stack.`,
            buffer: `Bolsters the formation with +${3 * tier} DEF and increases frontline pressure.`,
            elite: 'A powerful opponent with a stacking passive and telegraphed abilities.',
            boss: 'A regional threat with a stacking passive, telegraphed abilities and potential reinforcements.'
        };
        if (roleText[foe.role]) lines.push('', roleText[foe.role]);
        if (passive) {
            const unit = foe.passive === 'serrated_bleed' ? tier : 2 * tier;
            lines.push('', `PASSIVE · ${passive.name}`,
                passive.description,
                `${foe.passive === 'serrated_bleed' ? '+' : '−'}${unit} ${passive.effect} per stack.`);
        }
        if (telegraph) {
            const description = {
                berserk_heavy_windup: 'Doubles Base Bleed and adds an extra affliction stack on eligible responses.',
                spiked_carapace: `Gains ${6 * tier} DEF. Reflects Q’tik’s personal damage and destroys participating loose weasels.`,
                sweeping_cleave: 'Destroys a participating loose weasel and threatens 10% of Tansy’s maximum Veil on successful frontline responses.',
                aether_drain: `Restores up to ${10 * tier} HP per qualifying enemy hit.`,
                call_reinforcements: 'Calls additional opponents before the opening exchange unless interrupted.'
            }[telegraph.name];
            lines.push('', `TELEGRAPH · ${telegraphLabel(telegraph.name)}`,
                description || '', 'A successful Stun on this opponent cancels the telegraph.');
        }
        return lines.join('\n');
    }

    function makeBattleFoes(encounter, onSelect = null) {
        const list = el('div', { className: 'am-foe-list' });
        const cards = [];
        const refresh = () => {
            for (const { card, button, id } of cards) {
                const selected = Boolean(onSelect && combatSelections.target === id);
                card.dataset.selected = String(selected);
                button.setAttribute('aria-pressed', String(selected));
            }
        };

        encounter.foes.forEach((foe, index) => {
            if (foe.hp <= 0) return;
            const passive = COMBAT_AFFLICTIONS[foe.passive];
            const label = battleFoeName(foe, index);
            const role = combatFoeLabel({ ...foe, identity: null }, index);
            const button = el('button', {
                type: 'button',
                className: 'am-foe-select',
                disabled: !onSelect,
                onClick: () => {
                    if (!onSelect) return;
                    onSelect(foe.id);
                    refresh();
                }
            },
                el('div', { className: 'am-battle-line' },
                    el('span', { className: 'am-battle-name', text: label }),
                    el('b', { text: `Lv ${foe.level}`, style: { color: '#9caab8' } })
                ),
                battleMeter(foe.hp, foe.maxHp, '#ef4444'),
                el('div', { className: 'am-battle-line am-battle-meta' },
                    el('span', { text: foe.identity ? role : `Tier ${enemyTier(foe.level)}` }),
                    el('span', { text: `${foe.hp}/${foe.maxHp} HP` })
                ),
                passive ? el('div', {
                    className: 'am-battle-meta',
                    style: { color: '#e9a46d' },
                    text: `Passive: ${passive.name}`
                }) : null,
                foe.nextTelegraph ? el('div', {
                    className: 'am-battle-warning',
                    text: `⚠ ${telegraphLabel(foe.nextTelegraph)}`
                }) : null
            );
            const card = el('div', { className: 'am-foe' },
                button,
                el('details', null,
                    el('summary', { text: 'Inspect opponent' }),
                    el('div', {
                        className: 'aethermoor-ui-text',
                        text: battleFoeInspection(foe)
                    })
                )
            );
            cards.push({ card, button, id: foe.id });
            list.appendChild(card);
        });
        refresh();
        return list;
    }

    function appendBattleHistory(host, encounter) {
        const turns = encounter?.narrativeTurns || [];
        if (!turns.length) return;
        const colors = BATTLE_COLORS;
        const names = new Map(encounter.foes.map((foe, index) =>
            [foe.id, battleFoeName(foe, index)]
        ));
        const name = id => names.get(id) || 'Opponent';
        const who = owner => owner === 'qtik' ? 'Q’tik' : 'Tansy’s Veil';
        const sum = entries => entries.reduce((n, e) => n + Number(e.amount || 0), 0);
        const damage = turns.flatMap(t => t.damageEvents || []);
        const vitality = turns.flatMap(t => t.vitalityEvents || []);
        const defense = turns.flatMap(t => t.defenseEvents || []);
        const total = (kind, owner = null) => sum(vitality.filter(e =>
            e.kind === kind && (!owner || e.owner === owner)
        ));

        const summary = el('details', {
            className: 'am-battle-summary',
            open: encounter.status !== 'active'
        }, el('summary', {
            text: `BATTLE SUMMARY · ${turns.length} turns · ${sum(damage)} damage`
        }));
        const reports = new Map(turns.map(turn => [
            turn, combatTacticalReport(turn, names)
        ]));

        summary.appendChild(battleEvent('Total damage dealt', String(sum(damage)), colors.damage));

        // Historical turns lack tactical records. Never pretend their
        // missing healing data means the enemies recovered zero HP.
        const allReports = [...reports.values()];
        if (allReports.every(Boolean)) {
            const enemyHealing = allReports.reduce(
                (total, report) => total + report.enemyHealing, 0
            );
            const netLoss = allReports.reduce(
                (total, report) => total + report.netLoss, 0
            );

            if (enemyHealing > 0) {
                summary.appendChild(battleEvent(
                    'Enemy healing', `+${enemyHealing} HP`, colors.healing
                ));
            }

            summary.appendChild(battleEvent(
                'Net enemy HP lost', String(netLoss), colors.control
            ));

            const interruptedPower = turns.flatMap(
                turn => turn.tacticalEvents || []
            ).reduce((total, event) =>
                total + Number(event.shotPower || 0), 0
            );

            if (interruptedPower > 0) {
                summary.appendChild(battleEvent(
                    'Visor · Interrupted shot power',
                    String(interruptedPower), colors.shadow
                ));
            }
        }

        for (const [source, label] of Object.entries(COMBAT_DAMAGE_NAMES)) {
            const amount = sum(damage.filter(e => e.source === source));
            if (!amount) continue;
            summary.appendChild(battleEvent(`  ${label}`, String(amount),
                ['keen_edge', 'thorns_ward'].includes(source) ? colors.keystone :
                source === 'shadow_mender' ? colors.shadow : colors.muted));
        }
        for (const owner of ['qtik', 'tansy']) {
            summary.appendChild(battleEvent(`${who(owner)} · Damage taken`,
                `−${total('damage', owner)}`, colors.damage));
            const healed = total('healing', owner);
            if (healed) summary.appendChild(battleEvent(`${who(owner)} · Restored`,
                `+${healed}`, colors.healing));
        }
        for (const [source, label] of Object.entries(COMBAT_VITALITY_NAMES)) {
            const events = vitality.filter(e => e.source === source && e.kind !== 'damage');
            if (!events.length) continue;
            summary.appendChild(battleEvent(label,
                `${sum(events)} ${events[0].kind === 'prevention' ? 'prevented' : 'restored'}`,
                events[0].kind === 'prevention' ? colors.keystone : colors.healing));
        }
        const redirected = defense.reduce((n, e) => n + Number(e.redirected || 0), 0);
        if (redirected) summary.appendChild(battleEvent('Bodyguard · Redirected',
            `${redirected} toward Q’tik`, colors.control));
        const lost = turns.reduce((n, t) => n + Number(t.crewCondition?.weaselsDestroyed || 0), 0);
        const restored = turns.reduce((n, t) => n + Number(t.crewCondition?.weaselsRestored || 0), 0);
        if (lost || restored) summary.appendChild(battleEvent('Loose Shadow-Weasels',
            `−${lost} lost · +${restored} momentum`, colors.shadow));
        host.appendChild(summary);

        const log = el('div', { className: 'am-battle-log' });
        for (const turn of [...turns].reverse()) {
            const actions = turn.actions || {};
            const title = actions.flee ? 'Escape failed' :
                `${actions.qtik || 'Down'} / ${actions.tansy || 'Down'}`;
            const section = el('details', {
                className: 'am-battle-turn',
                open: turn === turns.at(-1)
            }, el('summary', { text: `Turn ${turn.turn} · ${title}` }));
            const hits = turn.damageEvents || [];
            const changes = turn.vitalityEvents || [];
            const afflictions = turn.afflictionEvents || [];
            const guards = turn.defenseEvents || [];
            const recipients = turn.recipients;
            section.appendChild(el('div', {
                className: 'am-battle-outcome',
                text: [
                    `${sum(hits)} dealt`,
                    `${sum(changes.filter(e => e.kind === 'damage'))} taken`,
                    `${sum(changes.filter(e => e.kind === 'healing'))} restored`,
                    `${hits.filter(e => e.defeated).length} defeated`
                ].join(' · ')
            }));
            const tactical = reports.get(turn);

            const appendBreakdown = (title, rows) => {
                if (!rows?.length) return;

                const block = el('div', {
                    className: 'am-battle-breakdown'
                }, el('div', {
                    className: 'am-battle-breakdown-title',
                    text: title
                }));

                for (const entry of rows) {
                    block.appendChild(battleEvent(
                        entry.label,
                        entry.value,
                        colors[entry.tone] || colors.muted
                    ));
                }
                section.appendChild(block);
            };

            if (tactical) {
                if (tactical.enemyHealing > 0) {
                    section.appendChild(el('div', {
                        className: 'am-battle-net',
                        text: `${tactical.damage} dealt · ` +
                            `${tactical.enemyHealing} enemy HP restored · ` +
                            (tactical.netLoss >= 0
                                ? `${tactical.netLoss} net enemy HP lost`
                                : `${-tactical.netLoss} net enemy HP gained`)
                    }));
                }

                appendBreakdown('TACTICAL EFFECTS', tactical.summary);
                appendBreakdown('HEALTH CHANGES', tactical.health);
            } else if (recipients?.stun) {
                section.appendChild(battleEvent('Stun',
                    recipients.interceptedStun
                        ? `${name(recipients.stun)} intercepted Stun for ${name(recipients.intended)}`
                        : name(recipients.stun), colors.control));
            }

            for (const note of turn.controlNotes || []) {
                section.appendChild(battleEvent('Control', note, colors.control));
            }

            const exchanges = [0, ...Array.from({ length: turn.exchangesResolved || 0 }, (_, i) => i + 1), 'end'];
            for (const ex of exchanges) {
                const rows = [];
                const detail = turn.exchangeDetails?.find(e => e.exchange === ex);
                const target = recipients?.attacks?.find(e => e.exchange === ex)?.target;
                if (target) rows.push(battleEvent('Attack focus', name(target), colors.control));

                const tacticalDetails = tactical?.details.filter(
                    entry => entry.exchange === ex
                ) || [];

                for (const entry of tacticalDetails.filter(
                    entry => entry.tone !== 'healing' &&
                        !entry.value.includes(' incoming')
                )) {
                    rows.push(battleEvent(
                        entry.label, entry.value,
                        colors[entry.tone] || colors.control
                    ));
                }

                for (const e of hits.filter(e => e.exchange === ex)) {
                    const source = COMBAT_DAMAGE_NAMES[e.source] || 'Attack';
                    const label = `${source}${e.spillover ? ' · spillover' : ''} → ${name(e.target)}`;
                    const row = battleEvent(label,
                        `−${e.amount} · ${e.defeated ? 'Defeated' : `${e.hpAfter} HP left`}`,
                        colors.damage);
                    if (['keen_edge', 'thorns_ward'].includes(e.source)) {
                        row.firstChild.style.color = colors.keystone;
                    } else if (e.source === 'shadow_mender') {
                        row.firstChild.style.color = colors.shadow;
                    }
                    rows.push(row);
                }
                for (const entry of tacticalDetails.filter(
                    entry => entry.tone === 'healing' ||
                        entry.value.includes(' incoming')
                )) {
                    const row = battleEvent(
                        entry.label, entry.value,
                        colors[entry.tone] || colors.muted
                    );
                    if (entry.value.includes(' incoming')) {
                        row.title = 'Incoming attack pressure before Wards, lethal saves and remaining HP limits. Actual HP lost is recorded separately.';
                    }
                    rows.push(row);
                }

                for (const e of guards.filter(e => e.exchange === ex)) {
                    rows.push(battleEvent(`Bodyguard · ${name(e.attacker)}`,
                        `${e.redirected} redirected · ${e.remaining} through`, colors.control));
                }

                for (const e of changes.filter(e => e.exchange === ex)) {
                    const source = COMBAT_VITALITY_NAMES[e.source] || e.source;
                    const prevented = e.kind === 'prevention';
                    const healed = e.kind === 'healing';
                    rows.push(battleEvent(`${who(e.owner)} · ${source}`,
                        prevented ? `${e.amount} prevented` :
                            `${healed ? '+' : '−'}${e.amount} · ${e.hpAfter} left`,
                        prevented ? colors.keystone : healed ? colors.healing : colors.damage));
                }
                for (const e of afflictions.filter(e => e.exchange === ex)) {
                    if (e.action === 'immunity') {
                        rows.push(battleEvent('Cleansing Tonic',
                            `${e.stacksRemoved} removed · Immune this turn`, colors.healing));
                        continue;
                    }
                    const def = COMBAT_AFFLICTIONS[e.type];
                    if (!def) continue;
                    const cleared = ['tonic', 'mender'].includes(e.action);
                    const text = e.action === 'blocked' ? 'Blocked' :
                        cleared ? `${e.before} → ${e.after} stacks` :
                        `${e.after} stacks · ${e.type === 'serrated_bleed' ? '+' : '−'}${e.penalty} ${def.effect}`;
                    const row = battleEvent(
                        `${def.name} · ${e.action === 'mender' ? 'Shadow-Mender' : e.action === 'tonic' ? 'Tonic' : name(e.source)}`,
                        text, cleared || e.action === 'blocked' ? colors.healing : colors.warning);
                    row.title = def.description;
                    rows.push(row);
                }
                for (const note of detail?.notes || []) {
                    // Structured entries already explain these effects.
                    // Retain the old text for historical combat records.
                    if (tactical && (
                        /intercepted with Guard|halved AoE|Visor disrupted|Aether-Drain restored| healed |Ice Patch knocked down/.test(note)
                    )) continue;

                    rows.push(battleEvent(
                        note === 'Enemy response missed' ? 'Miss' : 'Effect',
                        note,
                        note === 'Enemy response missed'
                            ? colors.muted
                            : colors.control
                    ));
                }

                if (!rows.length && !detail) continue;
                const rolls = detail ? ` · P:${detail.playerRoll ?? '–'} E:${detail.enemyRoll ?? '–'}` : '';
                section.appendChild(el('details', {
                    className: 'am-battle-exchange',
                    open: false
                }, el('summary', {
                    text: ex === 0 ? 'Preparation' : ex === 'end' ? 'End of turn' : `Exchange ${ex}${rolls}`
                }), ...rows));
            }
            if (turn.crewCondition) {
                const c = turn.crewCondition;
                section.appendChild(el('div', {
                    className: 'am-battle-outcome',
                    text: `Q’tik ${c.qtikHp}/${c.qtikMaxHp} · Tansy ${c.tansyHp}/${c.tansyMaxHp} · ${c.weasels} loose summons`
                }));
            }
            log.appendChild(section);
        }
        host.append(el('div', { className: 'am-battle-heading', text: 'COMBAT LOG · NEWEST FIRST' }), log);
    }

    function renderCombatInterface(host, state, { inWindow = false } = {}) {
        const encounter = state.encounter;
        host.classList.add('aethermoor-combat-surface');
        host.replaceChildren();

        const refreshCombatViews = async () => {
            if (document.getElementById('aethermoor_combat_window')) {
                await openAethermoorCombatWindow(true);
            }
            if (
                aethermoorPanelOpen &&
                aethermoorActiveTab === 'combat' &&
                aethermoorTabViews?.combat
            ) {
                await openCombatPanel(aethermoorTabViews.combat);
            }
        };

        const formatCombatRoundLog = (result, headerLine, { includeRewardLine = true } = {}) => {
            const resultFoes = result.summary?.encounter?.foes || [];
            const foeLabel = id => {
                const index = resultFoes.findIndex(foe => foe.id === id);
                return index >= 0 ? combatFoeLabel(resultFoes[index], index) : id;
            };
            const foeReplacements = resultFoes
                .map((foe, index) => [foe.id, combatFoeLabel(foe, index)])
                .sort((a, b) => b[0].length - a[0].length);
            const cleanLogLine = text => {
                let cleaned = String(text ?? '');
                for (const [id, label] of foeReplacements) {
                    if (id && cleaned.includes(id)) cleaned = cleaned.replaceAll(id, label);
                }
                return cleaned;
            };

            return [
                headerLine,
                ...(result.exchanges || []).map(exchange => {
                    const hits = (exchange.hits || [])
                        .filter(hit => hit.damage > 0)
                        .map(hit => `${foeLabel(hit.id)} −${hit.damage} HP (${hit.hp} left)`);
                    const rollTag = `[P:${exchange.playerRoll}${exchange.enemyRoll != null ? `/E:${exchange.enemyRoll}` : ''}]`;
                    const rawEffects = (exchange.effects || []).map(cleanLogLine);
                    const hasIcePatchKnockdown = rawEffects.some(line => line.startsWith('Ice Patch knocked down'));
                    const missNote = exchange.enemyMiss && !hasIcePatchKnockdown
                        ? '  Enemy attack missed (rolled 1).'
                        : null;
                    const cleanedEffects = rawEffects;
                    const tansyDamageAlreadyStated = exchange.backlineDamage > 0 && cleanedEffects.some(line =>
                        line.includes(`dealt ${exchange.backlineDamage} damage to Tansy`) ||
                        line.includes(`dealt ${exchange.backlineDamage} splash to Tansy`) ||
                        line.includes(`, ${exchange.backlineDamage} to Tansy)`)
                    );

                    return [
                        `Exchange ${exchange.exchange} ${rollTag}: ${hits.join('; ') || 'No damage dealt'}`,
                        ...(exchange.frontlineDamage > 0 ? [`  Q'tik took ${exchange.frontlineDamage} damage.`] : []),
                        ...(exchange.backlineDamage > 0 && !tansyDamageAlreadyStated ? [`  Tansy took ${exchange.backlineDamage} damage.`] : []),
                        ...(missNote ? [missNote] : []),
                        ...cleanedEffects.map(effect => `  ${effect}`)
                    ].join('\n');
                }),
                ...(result.turnEffects || []).map(cleanLogLine),
                '',
                `Remaining: ${resultFoes.filter(f => f.hp > 0).map(f => `${foeLabel(f.id)} ${f.hp}/${f.maxHp} HP`).join('; ') || 'none'}`,
                `Q'tik: ${result.summary.qtikHp}/${result.summary.qtikMaxHp} HP`,
                `Tansy: ${result.summary.tansyHp}/${result.summary.tansyMaxHp} HP`,
                ...(includeRewardLine
                    ? [result.rewards?.applied ? `Rewards: +${result.rewards.xp} XP, +${result.rewards.silver} silver` : 'No victory rewards yet.']
                    : [])
            ].join('\n');
        };

        const attemptFlee = async button => {
            if (aethermoorCombatBusy) return;
            aethermoorCombatBusy = true;
            button.disabled = true;
            try {
                const result = await runStoredMechanic({ actions: { flee: true } });
                assert(result?.ok === true, result?.error || 'Flee failed to resolve');

                if (result.rewards?.applied && result.summary?.encounter?.status === 'cleared') {
                    toastr.success(
                        'Escape failed, but Thorns Ward defeated the last opponent. Victory rewards received.',
                        'Aethermoor'
                    );
                    await refreshCombatViews();
                    return;
                }

                if (result.flee?.success || result.death?.totalDefeat) {
                    document.getElementById('aethermoor_combat_window')?.remove();
                    toastr.info(
                        result.flee?.success
                            ? 'Escaped from combat.'
                            : 'Both crew members fell and returned to the settlement.',
                        'Aethermoor'
                    );
                    openAethermoorTab('world');
                } else {
                    await refreshCombatViews();
                }
            } catch (error) {
                button.disabled = false;
                toastr.error(error instanceof Error ? error.message : String(error), 'Aethermoor');
            } finally {
                aethermoorCombatBusy = false;
            }
        };

        if (encounter?.status === 'spotted') {
            const foes = encounter.foes.map((foe, index) => ({ foe, index })).filter(({ foe }) => foe.hp > 0);
            const roster = foes.length
                ? foes.map(({ foe, index }) => `${combatFoeLabel(foe, index)} (${foe.hp}/${foe.maxHp} HP)`).join('\n')
                : 'No living foes recorded.';
            const journey = state.currentJourney;
            const journeyText = journey
                ? `\n\nJourney paused toward ${journey.destinationLabel}: ${journey.completedSegments}/${journey.totalSegments} segments. ` +
                  'Resolve or avoid this encounter before attempting another move.'
                : '';

            appendBattleCrew(host, state);
            const section = makeAethermoorSection(
                'ENCOUNTER SPOTTED',
                `Combat has not begun.${journeyText}`,
                'combat'
            );
            section.appendChild(makeBattleFoes(encounter));

            const actions = el('div', { className: 'aethermoor-action-row' });
            const decide = async disposition => {
                const buttons = actions.querySelectorAll('button');
                buttons.forEach(b => { b.disabled = true; });
                try {
                    const output = await runStoredMechanic({
                        cases: [{ name: `${disposition}_spotted_encounter`, kind: disposition }]
                    });
                    assert(
                        output?.ok === true && output.results?.[0]?.ok !== false,
                        output?.results?.[0]?.error || `Could not ${disposition} encounter`
                    );
                    if (disposition === 'engage') {
                        await openAethermoorCombatWindow(inWindow);
                    } else if (inWindow) {
                        document.getElementById('aethermoor_combat_window')?.remove();
                    }
                    if (aethermoorPanelOpen) renderAethermoorTab(aethermoorActiveTab);
                } catch (error) {
                    toastr.error(error instanceof Error ? error.message : String(error), 'Aethermoor');
                    buttons.forEach(b => { b.disabled = false; });
                }
            };

            actions.append(
                makeAethermoorAction('Engage', 'combat', () => decide('engage')),
                makeAethermoorAction('Avoid', 'world', () => decide('avoid'))
            );
            section.appendChild(actions);
            host.appendChild(section);
            appendOutOfCombatShadowFormation(host, state);
            appendCombatCommandPreview(host, state);
            return;
        }

        const qtikDown = state.crew.qtik.hp <= 0;
        const tansyDown = state.crew.tansy.hp <= 0;

        if (!encounter || encounter.status !== 'active' || (qtikDown && tansyDown)) {
            const message =
                qtikDown && tansyDown
                    ? 'Both crew members have fallen. Resolve death or respawn before continuing.'
                    : encounter?.status === 'cleared'
                        ? 'This encounter is cleared.'
                        : 'There is no active encounter.';

            host.appendChild(makeAethermoorSection('COMBAT', `${combatStatusText(state)}\n\n${message}`, 'combat'));

            const receipt = encounter?.status === 'cleared' ? encounter.victoryReceipt : null;
            if (receipt && receipt.encounterId === encounter.id) appendVictoryReceipt(host, receipt);

            appendBattleCrew(host, state);
            if (encounter) appendBattleHistory(host, encounter);

            appendOutOfCombatShadowFormation(host, state);
            appendCombatCommandPreview(host, state);
            return;
        }

        const currentStats = derived(state.crew);
        const comboForecast = el('div', { className: 'aethermoor-combat-forecast' });
        const refreshComboForecast = () => {
            const q = qtikDown ? null : combatSelections.qtik;
            const t = tansyDown ? null : combatSelections.tansy;
            const target = encounter.foes.find(f => f.id === combatSelections.target);
            const brute = encounter.foes.some(f => f.hp > 0 && f.role === 'brute');
            const notes = [];

            if (q === 'stun' && target?.nextTelegraph) {
                notes.push('Stun cancels the telegraph if it reaches this opponent.');
            }
            if (brute && target?.role !== 'brute' && q !== 'ice_patch' &&
                !['visor', 'overrun'].includes(t)) {
                notes.push('Guard may intercept the attack or Stun.');
            }
            if (q === 'ice_patch') notes.push('Opening enemy response interrupted. Guard and Cover disabled.');
            if (q === 'bodyguard') notes.push('Protects Tansy and blocks Cleave splash.');
            if (t === 'visor') {
                notes.push('Visor: Both companions bypass Guard. Disrupts eligible responses.');
            }


            comboForecast.textContent = [
                formatCombatComboPreview(state, q, t, combatSelections.target),
                ...notes,
                'Estimate assumes connecting strikes and unchanged defenses.'
            ].join('\n');
        };

        const qtikPotions = makePotionChoiceGroup(
            'qtik', state, refreshComboForecast
        );
        const tansyPotions = makePotionChoiceGroup(
            'tansy', state, refreshComboForecast
        );
        const tansyRaiseShadows = makeShadowActionChoiceGroup('raise', state, refreshComboForecast);
        const tansyUnfuseShadows = makeShadowActionChoiceGroup('unfuse', state, refreshComboForecast);
        const showSelectedSubGroups = () => {
            qtikPotions.hidden = combatSelections.qtik !== 'drink';
            tansyPotions.hidden = combatSelections.tansy !== 'drink';
            tansyRaiseShadows.hidden = combatSelections.tansy !== 'raise_shadow';
            tansyUnfuseShadows.hidden = combatSelections.tansy !== 'unfuse_shadow';
        };

        const qtikGroup = makeChoiceGroup(
            `Q'tik (${state.crew.qtik.hp}/${currentStats.qtikMaxHp} HP)`,
            'qtik',
            qtikCombatOptionsFor(state),
            combatSelections.qtik,
            value => { combatSelections.qtik = value; showSelectedSubGroups(); refreshComboForecast(); }
        );
        const tansyGroup = makeChoiceGroup(
            `Tansy (${state.crew.tansy.hp}/${currentStats.tansyMaxHp} HP)`,
            'tansy',
            tansyCombatOptionsFor(state),
            combatSelections.tansy,
            value => { combatSelections.tansy = value; showSelectedSubGroups(); refreshComboForecast(); }
        );

        if (!encounter.foes.some(foe => foe.id === combatSelections.target && foe.hp > 0)) {
            combatSelections.target = encounter.foes.find(foe => foe.hp > 0)?.id || null;
        }

        const targetGroup = makeBattleFoes(encounter, id => {
            combatSelections.target = id;
            refreshComboForecast();
        });

        const resultBox = el('pre', {
            className: 'aethermoor-combat-result',
            text: '',
            hidden: true
        });

        const resolveButton = makeAethermoorAction('Resolve Turn', 'combat', async () => {
            if (aethermoorCombatBusy) return;
            aethermoorCombatBusy = true;
            resolveButton.disabled = true;
            resolveButton.textContent = 'Resolving...';
            resultBox.hidden = false;
            if (!resultBox.textContent) resultBox.textContent = 'Resolving combat turn...';

            try {
                let shadowArgs = {};
                if (!tansyDown && combatSelections.tansy === 'raise_shadow') {
                    const selectedRaise = raiseShadowOptionsFor(state).find(
                        entry => entry.value === combatSelections.raiseShadowId
                    );
                    assert(selectedRaise, 'Select a shadow to raise');
                    shadowArgs = { shadowId: selectedRaise.shadowId, count: selectedRaise.nextCount };
                } else if (!tansyDown && combatSelections.tansy === 'unfuse_shadow') {
                    assert(combatSelections.unfuseShadowId, 'Select an active shadow to unfuse');
                    shadowArgs = { shadowId: combatSelections.unfuseShadowId, count: 1 };
                }

                const actionsInput = {
                    ...(qtikDown ? {} : { qtik: combatSelections.qtik }),
                    ...(tansyDown ? {} : { tansy: combatSelections.tansy }),
                    target: combatSelections.target,
                    ...(!qtikDown && combatSelections.qtik === 'drink' ? { qtikItem: combatSelections.qtikItem } : {}),
                    ...(!tansyDown && combatSelections.tansy === 'drink' ? { tansyItem: combatSelections.tansyItem } : {}),
                    ...(tansyDown ? {} : shadowArgs)
                };

                const result = await runStoredMechanic({ actions: actionsInput });
                assert(result?.ok === true, result?.error || 'Combat turn failed');

                resultBox.hidden = true;
                resultBox.textContent = '';

                const statusAfter = result.summary?.encounter?.status;
                if (statusAfter === 'fled' || statusAfter === 'dead') {
                    document.getElementById('aethermoor_combat_window')?.remove();
                    aethermoorActiveTab = 'world';
                    if (aethermoorPanelOpen) renderAethermoorTab('world');
                } else {
                    await refreshCombatViews();
                }
            } catch (error) {
                resultBox.hidden = false;
                resultBox.textContent = `Turn was not resolved: ${error instanceof Error ? error.message : String(error)}`;
                reportAethermoorError(error, 'Combat turn failed');
            } finally {
                aethermoorCombatBusy = false;
                resolveButton.disabled = false;
                resolveButton.textContent = 'Resolve Turn';
            }
        });

        const survivorBanner = (qtikDown || tansyDown)
            ? makeAethermoorSection(
                'COMPANION DOWN · LAST STAND',
                qtikDown
                    ? "Q'tik is at 0 HP. Her commands, DEF, and 90% frontline mitigation are offline — surviving frontline enemies will hit Tansy for full raw ATK.\nTansy can push for a solo kill or attempt to flee. The death XP penalty has already been applied once."
                    : "Tansy is at 0 HP. Her commands, gear, and summons are offline.\nQ'tik can fight solo with her own ATK/DEF or attempt to flee. The death XP penalty has already been applied once.",
                'combat'
            )
            : null;
        const fleeButton = makeAethermoorAction('Attempt Flee', 'combat', () => attemptFlee(fleeButton));
        appendBattleCrew(host, state);
        host.append(
            el('div', {
                className: 'am-battle-heading',
                text: `OPPONENTS · ${encounter.foes.filter(f => f.hp > 0).length} REMAINING`
            }),
            targetGroup
        );
        if (survivorBanner) host.appendChild(survivorBanner);

        host.appendChild(el('div', {
            className: 'aethermoor-combat-controls am-battle-actions'
        },
            qtikDown ? null : qtikGroup,
            qtikDown ? null : qtikPotions,
            tansyDown ? null : tansyGroup,
            tansyDown ? null : tansyPotions,
            tansyDown ? null : tansyRaiseShadows,
            tansyDown ? null : tansyUnfuseShadows,
            comboForecast,
            el('div', { className: 'aethermoor-combat-actions' }, resolveButton, fleeButton),
            resultBox
        ));
        appendBattleHistory(host, encounter);
        updateCombatAbilityButtons(host, state);
        showSelectedSubGroups();
        refreshComboForecast();

        try {
            updateCombatTooltips(host, state);
        } catch (error) {
            console.warn('[Aethermoor] Combat tooltip decoration failed', error);
        }
    }

    async function openAethermoorCombatWindow(inPlace = false) {
        addAethermoorPanelStyles();
        const metadata = getContext().chatMetadata;
        const snapshot = await readStoredCombatState();
        assert(getContext().chatMetadata === metadata, 'Chat changed before the combat window could open');

        const state = snapshot.state;
        markCombatViewRendered(snapshot);

        const existingPanel = inPlace ? document.getElementById('aethermoor_combat_window') : null;
        if (!inPlace) document.getElementById('aethermoor_combat_window')?.remove();
        const savedScrollTop = existingPanel ? existingPanel.scrollTop : 0;

        const encounter = state.encounter;
        const titleSuffix = encounter?.status === 'active'
            ? `Turn ${encounter.turn} · Active`
            : encounter?.status === 'spotted'
                ? 'Encounter Spotted'
                : encounter?.status === 'cleared'
                    ? 'Victory'
                    : 'Standby';
        const titleText = `System Log // Combat · ${titleSuffix}`;

        let panel = existingPanel;
        let body;
        let close;

        if (panel) {
            const titleNode = panel.querySelector('.aethermoor-shop-title');
            if (titleNode) titleNode.textContent = titleText;
            body = panel.querySelector('.aethermoor-combat-window-body');
            if (!body) {
                body = el('div', { className: 'aethermoor-combat-window-body' });
                panel.appendChild(body);
            }
        } else {
            close = el('button', {
                type: 'button',
                className: 'aethermoor-panel-close',
                text: 'Close',
                onClick: () => panel.remove()
            });
            const header = el('div', { className: 'aethermoor-shop-header' },
                el('b', { className: 'aethermoor-shop-title', text: titleText }),
                close
            );
            body = el('div', { className: 'aethermoor-combat-window-body' });
            panel = el('section', {
                id: 'aethermoor_combat_window',
                className: 'aethermoor-shop aethermoor-combat-window',
                attrs: { role: 'dialog', 'aria-label': 'Combat' }
            }, header, body);
            document.body.appendChild(panel);
            attachAethermoorWindowGeometry(panel, header, AETHERMOOR_COMBAT_GEOMETRY_KEY);
        }

        renderCombatInterface(body, state, { inWindow: true });

        if (inPlace) {
            panel.scrollTop = savedScrollTop;
        } else if (close) {
            close.focus();
        }
    }

    async function openCombatPanel(inlineHost) {
        addAethermoorPanelStyles();
        assert(inlineHost instanceof HTMLElement, 'Combat must render inside the Aethermoor Combat tab');
        const snapshot = await loadTabSnapshot(inlineHost, 'COMBAT', 'combat');
        if (!snapshot) return;
        const state = snapshot.state;
        const encounter = state.encounter;

        markCombatViewRendered(snapshot);
        inlineHost.replaceChildren();

        const livingFoes = (encounter?.foes || [])
            .map((foe, index) => ({ foe, index }))
            .filter(({ foe }) => foe.hp > 0);
        const roster = livingFoes
            .map(({ foe, index }) => `${combatFoeLabel(foe, index)} · ${foe.hp}/${foe.maxHp} HP`)
            .join('\n');

        const summaryText = encounter?.status === 'active'
            ? `${combatStatusText(state)}\n${roster || 'No living foes.'}`
            : encounter?.status === 'spotted'
                ? `Encounter spotted:\n${roster || 'No living foes.'}\n\nCombat has not begun.`
                : encounter?.status === 'cleared'
                    ? `${combatStatusText(state)}\n\nEncounter cleared.`
                    : `${combatStatusText(state)}\n\nNo active encounter.`;

        const hub = makeAethermoorSection('COMBAT WINDOW', summaryText, 'combat');
        const openBtn = makeAethermoorAction(
            encounter?.status === 'active' ? 'Open Combat Window (Fight!)' : 'Open Combat Window',
            'combat',
            async () => {
                const existing = document.getElementById('aethermoor_combat_window');
                if (existing) {
                    existing.remove();
                    return;
                }
                try {
                    await openAethermoorCombatWindow();
                } catch (error) {
                    toastr.error(error instanceof Error ? error.message : String(error), 'Aethermoor');
                }
            }
        );
        hub.appendChild(openBtn);

        if (encounter?.status === 'spotted') {
            const quickRow = el('div', { className: 'aethermoor-action-row' });
            const decide = async disposition => {
                quickRow.querySelectorAll('button').forEach(b => { b.disabled = true; });
                try {
                    const output = await runStoredMechanic({
                        cases: [{ name: `${disposition}_spotted_encounter`, kind: disposition }]
                    });
                    assert(
                        output?.ok === true && output.results?.[0]?.ok !== false,
                        output?.results?.[0]?.error || `Could not ${disposition} encounter`
                    );
                    if (disposition === 'engage') {
                        await openAethermoorCombatWindow();
                    }
                    await openCombatPanel(inlineHost);
                } catch (error) {
                    toastr.error(error instanceof Error ? error.message : String(error), 'Aethermoor');
                    quickRow.querySelectorAll('button').forEach(b => { b.disabled = false; });
                }
            };
            quickRow.append(
                makeAethermoorAction('Engage', 'combat', () => decide('engage')),
                makeAethermoorAction('Avoid', 'world', () => decide('avoid'))
            );
            hub.appendChild(quickRow);
        }

        inlineHost.appendChild(hub);

        if (encounter?.status !== 'active') {
            const receipt = encounter?.status === 'cleared' ? encounter.victoryReceipt : null;
            if (receipt && receipt.encounterId === encounter.id) {
                appendVictoryReceipt(inlineHost, receipt);
            }
            appendOutOfCombatShadowFormation(inlineHost, state);
        }
    }

    function openNarrationDebug() {
        const metadata = getContext().chatMetadata;
        assert(metadata, 'Open a chat before viewing narration diagnostics');
        document.getElementById('aethermoor_narration_debug')?.remove();

        const status = el('div', { className: 'aethermoor-ui-text' });
        const output = el('div', { className: 'aethermoor-debug-records' });

        async function copyDebugText(text, label) {
            await copyTextToClipboard(text);
            toastr.info(`${label} copied to clipboard.`, 'Narration Debug');
        }

        async function changeDebug(change) {
            try {
                assert(getContext().chatMetadata === metadata, 'Chat changed; reopen Narration Debug in the current chat');
                await saveNarrationDebugChange(metadata, change);
                refresh();
            } catch (error) {
                toastr.error(error.message || String(error), 'Narration Debug');
            }
        }

        const toggle = makeAethermoorAction('Enable recording', 'world', () => {
            void changeDebug(debug => { debug.enabled = !debug.enabled; });
        });
        const refreshButton = makeAethermoorAction('Refresh records', 'world', refresh);
        const clear = makeAethermoorAction('Clear records', 'world', () => {
            void changeDebug(debug => { debug.entries = []; debug.errors = []; });
        });
        const createTestRumor = makeAethermoorAction('Create test rumor', 'world', async () => {
            try {
                const result = await runStoredMechanic({
                    cases: [{
                        name: 'debug_create_rumor',
                        kind: 'debug_create_rumor',
                        inquiryId: `watchtower-test-${Date.now()}`,
                        reason: 'Test Rumor Site',
                        completionEvidence: 'A debug rumor points to a test destination.'
                    }]
                });
                assert(
                    result?.ok === true && result.results?.[0]?.ok !== false,
                    result?.results?.[0]?.error || 'Could not create test rumor'
                );
                toastr.info('Test rumor created.', 'Aethermoor Debug');
            } catch (error) {
                toastr.error(error instanceof Error ? error.message : String(error), 'Aethermoor Debug');
            }
        });
        const resetCampaign = makeAethermoorAction('Reset This Chat’s Campaign', 'world', async () => {
            if (window.prompt('This permanently replaces this chat’s Aethermoor campaign state. The chat messages will remain. Type RESET to continue.') !== 'RESET') {
                return;
            }
            resetCampaign.disabled = true;
            try {
                await resetAethermoorCampaign(metadata);
                clearAethermoorContractNotifications();
                for (const id of [
                    'aethermoor_shop_window', 'aethermoor_herbalist_window',
                    'aethermoor_inn_window', 'aethermoor_charsheet_window',
                    'aethermoor_combat_window'
                ]) {
                    document.getElementById(id)?.remove();
                }
                clearAethermoorQueuedMove();
                clearAethermoorQueuedInn();
                aethermoorCombatLogEntries = [];
                aethermoorCombatLogEncounterId = null;
                aethermoorCharacterSheetViewKey = null;
                combatSelections.target = null;
                aethermoorActiveTab = 'world';
                if (aethermoorPanelOpen) renderAethermoorTab('world');
                panel.remove();
                toastr.success('This chat’s campaign reset to its level-1 start. Earlier chat messages were not deleted.', 'Aethermoor');
            } catch (error) {
                resetCampaign.disabled = false;
                reportAethermoorError(error, 'Campaign reset failed');
            }
        });

        const header = el('header', { className: 'aethermoor-panel-header' },
            el('b', { className: 'aethermoor-panel-title', text: 'NARRATION DEBUG' }),
            el('button', { type: 'button', className: 'aethermoor-panel-close', text: 'Close', onClick: () => panel.remove() })
        );
        const syncNote = el('div', { className: 'aethermoor-ui-text' });
        const syncSelect = el('select', { className: 'text_pole' });
        const syncButton = makeAethermoorAction('Snap Here (No Travel Roll)', 'quest', async () => {
            const destinationId = syncSelect.value;
            if (!destinationId) return;
            syncButton.disabled = true;
            try {
                assert(
                    getContext().chatMetadata === metadata,
                    'Chat changed; reopen Narration Debug in the current chat'
                );
                const result = await runStoredMechanic({
                    cases: [{
                        name: 'debug_sync_location',
                        kind: 'sync_location',
                        destinationId
                    }]
                });
                assert(
                    result?.ok === true && result.results?.[0]?.ok !== false,
                    result?.results?.[0]?.error || 'Could not sync location'
                );
                clearAethermoorQueuedMove();
                const label = result.results[0].result?.destinationLabel || destinationId;
                toastr.success(`Location synced to ${label}.`, 'Aethermoor Debug');
                refresh();
                if (aethermoorPanelOpen) renderAethermoorTab(aethermoorActiveTab);
            } catch (error) {
                toastr.error(error instanceof Error ? error.message : String(error), 'Aethermoor Debug');
                refresh();
            }
        });
        const syncSection = el('section', {
            className: 'aethermoor-ui-section',
            dataset: { accent: 'quest' }
        },
            el('div', { className: 'aethermoor-ui-heading', text: 'SYNC LOCATION (FICTION DESYNC)' }),
            syncNote,
            syncSelect,
            syncButton
        );

        const panel = el('section', {
            id: 'aethermoor_narration_debug',
            className: 'aethermoor-panel',
            style: { zIndex: '10002' },
            attrs: { role: 'dialog', 'aria-label': 'Narration Debug' }
        },
            header,
            el('main', { className: 'aethermoor-panel-content' },
                status,
                syncSection,
                el('div', { className: 'aethermoor-ui-actions' }, toggle, refreshButton, clear, createTestRumor, resetCampaign),
                output
            )
        );

        function refreshSyncLocation() {
            const state = metadata[AETHERMOOR_METADATA_KEY]?.state;
            syncSelect.replaceChildren();

            if (!state) {
                syncNote.textContent = 'No active campaign in this chat.';
                syncSelect.disabled = true;
                syncButton.disabled = true;
                return;
            }

            const blockedReason = state.activeInstanceId
                ? 'Leave the current instance before syncing location.'
                : ['active', 'spotted'].includes(state.encounter?.status)
                    ? 'Resolve or avoid the current encounter before syncing location.'
                    : null;

            const currentPlace = state.places?.[state.currentLocationId];
            const currentLabel = currentPlace?.label || state.currentLocationId || 'Unknown';
            const options = [];
            const seen = new Set();

            const addOption = (id, label) => {
                if (!id || seen.has(id)) return;
                if (!canSyncLocation(state, id)) return;
                const alreadyHere =
                    state.currentLocationId === id &&
                    !state.currentJourney &&
                    state.currentPosition?.nodeId === id;
                if (alreadyHere) return;
                seen.add(id);
                options.push({ id, label });
            };

            for (const settlement of Object.values(state.world?.settlements || {})) {
                if (settlement?.zone === state.zone && settlement.locationId) {
                    addOption(settlement.locationId, `${settlement.label} · Settlement`);
                }
            }

            for (const quest of ensureQuestJournal(clone(state)).accepted) {
                if (quest?.status !== 'in_progress' || !quest.destinationId) continue;
                const place = state.places?.[quest.destinationId];
                if (place?.zone === state.zone) {
                    addOption(quest.destinationId, `${place.label} · Quest (${quest.title})`);
                }
            }

            for (const lead of Object.values(state.leads || {})) {
                if (lead?.kind !== 'rumor' || lead.status !== 'known' || lead.targetType !== 'place') continue;
                const place = state.places?.[lead.targetId];
                if (place?.zone === state.zone) {
                    addOption(lead.targetId, `${place.label} · Rumor`);
                }
            }

            for (const site of Object.values(state.instances || {})) {
                if (
                    site?.zone === state.zone &&
                    site.entranceId &&
                    state.places?.[site.entranceId]
                ) {
                    addOption(site.entranceId, `${site.label} · Instance Entrance`);
                }
            }

            for (const place of Object.values(state.places || {})) {
                if (place?.id && place.zone === state.zone && place.testOnly !== true) {
                    addOption(place.id, place.label || place.id);
                }
            }

            for (const opt of options) {
                syncSelect.appendChild(el('option', { value: opt.id, text: opt.label }));
            }

            const journeyNote = state.currentJourney
                ? ` (mid-journey to ${state.currentJourney.destinationLabel})`
                : '';
            syncNote.textContent = blockedReason
                ? `Current: ${currentLabel}${journeyNote}\n${blockedReason}`
                : options.length === 0
                    ? `Current: ${currentLabel}${journeyNote}\nNo other known places in this zone.`
                    : `Current: ${currentLabel}${journeyNote}\nSnaps to a known place and runs arrival quest checks without rolling travel.`;

            const disabled = Boolean(blockedReason) || options.length === 0;
            syncSelect.disabled = disabled;
            syncButton.disabled = disabled;
        }

        function refresh() {
            const debug = metadata[AETHERMOOR_DEBUG_KEY];
            const entries = debug?.entries || [];
            const errors = debug?.errors || [];

            refreshSyncLocation();

            status.textContent =
                `Recording: ${debug?.enabled ? 'ON' : 'OFF'} · ` +
                `${entries.length}/${AETHERMOOR_DEBUG_LIMIT} events · ` +
                `${errors.length}/${AETHERMOOR_DEBUG_LIMIT} errors\n` +
                'Errors are saved even when narration recording is OFF.\n' +
                'Private diagnostic context may contain hidden quest information.';
            toggle.textContent = debug?.enabled ? 'Disable recording' : 'Enable recording';
            output.replaceChildren(
                el('div', { className: 'aethermoor-ui-heading', text: `SAVED ERRORS · ${errors.length}` }),
                ...[...errors].reverse().map(entry => el('section', { className: 'aethermoor-debug-record' },
                    el('div', {
                        className: 'aethermoor-ui-text',
                        text: `${entry.time} · Revision ${entry.revision ?? 'none'}\n${entry.context}\n${entry.message}`
                    }),
                    makeAethermoorAction('Copy error', 'world', () => void copyDebugText(JSON.stringify(entry, null, 2), 'Error record'))
                )),
                el('div', { className: 'aethermoor-ui-heading', text: `NARRATION EVENTS · ${entries.length}` }),
                ...(entries.length === 0
                    ? [el('div', { className: 'aethermoor-ui-text', text: 'No narration records.' })]
                    : [...entries].reverse().map((entry, index) => {
                        const details = entry.details || {};
                        const copyLabel = entry.type === 'assistant_notification'
                            ? 'Copy observed message'
                            : entry.type === 'handoff_injected'
                                ? 'Copy injected handoff'
                                : 'Copy record';
                        const copyPayload = typeof details.text === 'string'
                            ? details.text
                            : JSON.stringify(details, null, 2);

                        return el('section', { className: 'aethermoor-debug-record' },
                            el('div', { className: 'aethermoor-ui-heading', text: `${entries.length - index}. ${entry.type} · ${entry.time}` }),
                            el('div', {
                                className: 'aethermoor-ui-text',
                                text: `Revision: ${entry.revision ?? 'none'}` +
                                    (details.eventType ? ` · Event: ${details.eventType}` : '') +
                                    (details.messageId !== undefined && details.messageId !== null ? ` · Message: ${details.messageId}` : '')
                            }),
                            makeAethermoorAction(copyLabel, 'world', () => void copyDebugText(copyPayload, 'Diagnostic text'))
                        );
                    }))
            );
        }

        document.body.appendChild(panel);
        attachAethermoorWindowGeometry(panel, header, 'aethermoorDebugWindowGeometry');
        refresh();
    }

    return {
        createAethermoorController,
        registerAethermoorCombatAutoRefresh,
        registerAethermoorCampaignAutoRefresh,
        scheduleAethermoorContractNotifications,
        scheduleOfferedQuestPopups,
        clearAethermoorContractNotifications,
        updateAethermoorPauseButton,
        aethermoorStatusReadouts,
        takeQueuedMove,
        takeQueuedInn
    };
}
// This is the end of ui.js
