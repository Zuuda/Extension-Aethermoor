# Aethermoor Extension — Module Map

Dependency order (strictly one-way, no circular imports):
`data.js` → `core.js` → `narration.js` → `ui.js` ← `index.js`

## `data.js` — Static Catalogs (pure data, no imports)
- `ZONE_NAMES`, `WORLD_SCHEMA_VERSION`, `WORLD_FLAVOR_COOLDOWN`
- `WORLD_GEOGRAPHY` (terrain graph), `WORLD_FLAVORS` (Pre-Calamity flavor deck), `WORLD_ZONE_OVERRIDES`, `ONWARD_DIRECTIONS`
- `KEYSTONE_TRINKETS` (Tansy `neck` & Q'tik `amulet` definitions)
- `AETHERMOOR_ACHIEVEMENTS` (all milestone definitions, requirements, blurbs, stat bonuses, chains)
- `QUEST_ARCHETYPES`, `QUEST_ARCHETYPES_BY_CHANNEL`

## `core.js` — Pure Math, RNG, Stats & Loot (imports `data.js`)
- Deterministic hashing & RNG: `worldHash`, `worldChoice`, `createWorldSeed`, `roll`
- Zones & progression: `ZONES`, `zoneDisplayName`, `zoneNumber`, `enemyTier`, `nextXp`, `mobStats`, `xpForKill`, `silverForKill`, `applyXp`
- Crew stats & gear: `TANSY_SLOTS`, `QTIK_SLOTS`, `MODULAR_TANSY`, `gearBonus`, `derived`, `live`
- Keystone trinkets: `lukTrinketMultiplier`, `equippedTrinket`, `trinketBudget`, `rollTrinketFromState`
- Shadows: `SHADOW_UNLOCK_LEVEL`, `SHADOW_TYPE_LABELS`, `shadowTierFromLevel`, `shadowSummaryText`, `detectPostCombatShadowImprints`, `shadowMechanics`
- Achievements: `achievementBonuses`, `formatAchievementBonus`
- Consumables & cosmetics: `CONSUMABLE_CATALOG`, `consumableDefinition`, `herbalistStock`, `consumableDisplayName`, `normalizeConsumableInventory`, `cosmeticStockName`, `gearCosmeticStockKey`, `potionCosmeticStockKey`
- Loot & labels: `LOOT_RARITY_INFO`, `ZONE_LOOT_MATERIALS`, `lootStatFromRarity`, `lootBonus`, `rollLootFromState`, `resolveLootSeed`, `combatFoeLabel`, `narrativeFoeLabel`

## `narration.js` — System HTML Cards & GM Handoff Packets (imports `core.js`)
- HTML cards: `escapeSystemLogHtml`, `systemLogCardHtml`, `contractOfferedCardHtml`, `contractCompleteCardHtml`, `xpProgressCardHtml`, `acquiredItemsCardHtml`, `achievementUnlockedCardHtml`, `landmarkDiscoveredCardHtml`, `shadowImprintsCardHtml`, `aetherNetReceiptCardHtml`
- Formatting helpers: `GEAR_SLOT_LABELS`, `gearSlotLabel`, `formatGearLabel`, `TRADE_MARKET_LABELS`
- GM narration packets: combat (`combatNarrationPacket`, `combatRecapPrompt`, `discoveryNarrationPacket`, `avoidEncounterNarrationPacket`), travel/instances (`travelNarrationPacket`, `trailSignInvestigationNarrationPacket`, `instanceNarrationPacket`, `instanceChestNarrationPacket`, `onwardRoadsContextPacket`), quests/MSQ (`questOfferNarrationPacket`, `msqOfferNarrationPacket`, `questActionNarrationPacket`, `questDiscoveryContextPacket`, `questDiscoveryNarrationPacket`, `questDeliveryNarrationPacket`, `questTerminalNarrationPacket`), inventory/economy/shadows (`inventoryActionNarrationPacket`, `innRestNarrationPacket`, `tradeListingNarrationPacket`, `tradeSettleNarrationPacket`, `shadowBindNarrationPacket`), settlement/world setup (`settlementWorkContextPacket`, `zoneSpineRequestPacket`, `stockNamingRequestPacket`)

## `ui.js` — All DOM, Popups, Windows & Tabs (imports `data.js`, `core.js`, `narration.js`)
- Exported factory `createAethermoorUi(api)` wired by `index.js`
- Popups: contract offer/progress notifications, shadow imprint binding popup
- Modal windows: Blacksmith/Gear shop, Herbalist, Inn Services, Character Sheet & Paper Doll, Narration Debug & Campaign Reset
- Panel tabs: Combat (controls, combo preview, tooltips, out-of-combat Shadow Formation), Quests, World (journeys, rumors, Onward Crossroads/Swerve, Crew Knowledge), Instance (interactive SVG room map, chests), Inventory (purse, supplies, potions, curios, bag), Shops, Achievements (chaseable table + copy for chat), Aether-Net
- Queued move/inn bar & panel geometry persistence

## `index.js` — Game Engine, State Persistence & SillyTavern Hooks
- World & Crossroads generation: `ensureWorldRecords`, `buildOnwardOptions`, `applyOnwardOptionToNextZone`, `resolveWorldAction`
- Combat engine: `validate`, `resolveTurn`, `spawnEncounter`, `spawnNormalPack`, `finalizeEncounterRewards`, `evaluateAethermoorAchievements`, telegraphs & passives
- Travel, signs & instances: `resolveTravelStep`, `resolveTrailSignInvestigation`, `ensureKnownInstance`, `createHiddenInstance`, `resolveInstanceAction`, `resolveInstanceChestOpen`, `resolveInstanceTheme`, `shortestRoute`
- Quests, MSQ & Spine: `resolveQuestSeed`, `resolveQuestAction`, `resolveQuestEvent`, `resolveZoneSpine`, `resolveMsqAction`, `buildMsqChapterQuest`
- Economy, inventory & social: `equipBagItem`, `resolveTradeAction`, `resolveVendorAction`, `resolveVendorTradeCommit`, `resolveHerbalistAction`, `resolveInnAction`, `resolveCurioAction`, `resolveConsumableAction`, `resolveShadowDeckAction`, `resolveSocialWorkOpportunity`, `resolveSocialWorkReveal`, `resolvePreparedNpcSeeds`, `resolveStockNames`
- Persistence & SillyTavern lifecycle: `resolveBatch`, `runStoredMechanic`, `resetAethermoorCampaign`, `aethermoorMechanicsInterceptor`, `extractAethermoorQuestEvents`, `processAethermoorAssistantEvents`, `consumeAethermoorHandoff`, `registerAethermoorGenerationCleanup`

## Quirk Reminder
- Never use title-case "F" + "inal" in identifiers, strings, or comments (provider strips it). Use `isClimax` / `Last` / `Climax` / lowercase `final` / `FINAL`.
