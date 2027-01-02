// This is the start of data.js
/*
 * Static campaign catalogs for Aethermoor.
 * Pure data only — no runtime state, RNG, or imports from other modules.
 */
export const ZONE_NAMES = {
    1: 'Thornhaven Valley'
};

export const WORLD_SCHEMA_VERSION = 1;
export const WORLD_FLAVOR_COOLDOWN = 6;

/*
 * Regional progression is established once on actual arrival.
 *
 * Combat difficulty, equipment quality and regional purchasing
 * power are deliberately independent progression references.
 *
 * Changing these settings affects future arrivals only.
 * Previously visited regions retain their saved references.
 *
 * Thornhaven is an introductory region. Its equipment floor,
 * local economy and enemy progression remain at Level 1.
 */
export const REGION_PROGRESSION = {
    version: 1,

    introductoryZone: 1,
    introductoryLevel: 1,

    equipmentOffset: 2,
    economicOffset: 0,

    defaultDifficulty: 'standard',

    difficulties: {
        relaxed: {
            id: 'relaxed',
            label: 'Relaxed',
            offset: 0,
            note: 'Combat base matches entry Lv'
        },

        standard: {
            id: 'standard',
            label: 'Standard',
            offset: 3,
            note: '+3 combat Lv vs entry'
        },

        hard: {
            id: 'hard',
            label: 'Hard',
            offset: 5,
            note: '+5 combat Lv vs entry'
        }
    }
};

/*
 * Profiles describe traversable geographic regions. Terrain flows
 * gradually along `next` edges without immediately backtracking.
 */
export const WORLD_GEOGRAPHY = {
    valley: { label: 'river valley', next: ['marsh_edge', 'rising_hills', 'hills', 'deep_forest'] },
    marsh_edge: { label: 'marsh outskirts', next: ['marsh', 'valley'] },
    marsh: { label: 'deep marsh', next: ['karst', 'marsh_edge'] },
    karst: { label: 'karst caverns', next: ['hills', 'subterranean', 'badlands'] },
    hills: { label: 'open hills', next: ['rising_hills', 'valley', 'coastal_uplands', 'deep_forest', 'badlands'] },
    rising_hills: { label: 'rising uplands', next: ['mountain', 'badlands'] },
    mountain: { label: 'mountain slopes below the snowline', next: ['snowline', 'ashlands'] },
    snowline: { label: 'mountain snowline', next: ['high_mountain', 'descending_mountain', 'tundra'] },
    high_mountain: { label: 'high snowy mountains', next: ['descending_mountain', 'sky_islands', 'tundra'] },
    descending_mountain: { label: 'descending mountain valleys', next: ['coastal_uplands', 'valley'] },
    coastal_uplands: { label: 'uplands overlooking the coast', next: ['coast'] },
    coast: { label: 'coastal shores and tidal inlets', next: ['ocean', 'coastal_uplands'] },
    ocean: { label: 'ocean crossings and inhabited sea routes', next: ['floating_city', 'archipelago'] },
    floating_city: { label: 'floating-city waters', next: ['archipelago', 'underwater', 'sky_islands'] },
    underwater: { label: 'inhabited underwater passages', next: ['archipelago', 'subterranean'] },
    archipelago: { label: 'island chains', next: ['far_coast', 'ocean'] },
    far_coast: { label: 'shores of another landmass', next: ['valley', 'hills', 'marsh_edge', 'jungle', 'desert'] },
    desert: { label: 'arid desert and dune basins', next: ['badlands', 'hills', 'coast'] },
    badlands: { label: 'ochre badlands and canyonlands', next: ['desert', 'rising_hills', 'karst', 'ashlands'] },
    deep_forest: { label: 'vast ancient woodland', next: ['valley', 'hills', 'marsh_edge', 'jungle'] },
    jungle: { label: 'tropical jungle and river basins', next: ['coast', 'marsh_edge', 'archipelago', 'deep_forest'] },
    ashlands: { label: 'volcanic ashlands and geothermal calderas', next: ['badlands', 'mountain', 'karst'] },
    blight_wastes: { label: 'aether-scarred wastes and dead ruins', next: ['badlands', 'hills', 'marsh_edge', 'valley'] },
    ruined_expanse: { label: 'sprawling dead-empire urban ruins', next: ['valley', 'hills', 'coast', 'blight_wastes'] },
    tundra: { label: 'frozen steppe and glacial tundra', next: ['snowline', 'high_mountain', 'coast'] },
    sky_islands: { label: 'drifting sky-islands held aloft by Imperial lift-cores', next: ['high_mountain', 'floating_city', 'coastal_uplands'] },
    subterranean: { label: 'vast inhabited underground caverns', next: ['karst', 'ashlands', 'underwater'] }
};

/*
 * Pre-Calamity Flavor Deck. Every locale bends to the same broken-empire
 * spine so special flavors feel native to Aethermoor. Unchosen Crossroads
 * options never burn cooldown; cooldown and visit counts increment only
 * on actual arrival. Charted Swerves may use any card or a custom premise.
 */
export const WORLD_FLAVORS = {
    frontier: {
        id: 'frontier',
        label: 'Post-Calamity Frontier',
        hook: 'Settlers eking out a living inside half-understood Imperial bones—farming around dead conduits and salvaging what they cannot repair.',
        rumor: 'Ordinary frontier trade road; steady salvage, grounded locals, and a clean stretch to push onward.',
        terrains: Object.keys(WORLD_GEOGRAPHY)
    },
    aether_body_arts: {
        id: 'aether_body_arts',
        label: 'Aether Body-Arts Sect',
        hook: 'Monastic lineages preserving Pre-Calamity kinetic and aether body-arts; draws Immortals prodding the System for martial classes.',
        rumor: 'Travelers mention austere cliffside lineages training in old Imperial body-arts, packed with martial-minded Immortals.',
        terrains: ['hills', 'rising_hills', 'mountain', 'snowline', 'high_mountain', 'floating_city', 'archipelago', 'sky_islands', 'deep_forest', 'badlands']
    },
    foundry_city: {
        id: 'foundry_city',
        label: 'Reverse-Engineered Foundry-City',
        hook: 'Artificer guilds built over an intact Imperial manufactory, running aether-steam engines and clockwork workshops.',
        rumor: 'Caravans talk of coal-and-aether smoke rising from guilds that actually got an old Imperial manufactory running again.',
        terrains: ['valley', 'karst', 'hills', 'rising_hills', 'mountain', 'descending_mountain', 'coast', 'ashlands', 'subterranean', 'ruined_expanse']
    },
    aether_rail: {
        id: 'aether_rail',
        label: 'Aether-Rail Junction',
        hook: 'A bustling frontier boomtown built around a still-running Pre-Calamity freight line; caravans, surveyors, and train-guards.',
        rumor: 'Teamsters say an intact Imperial freight rail still hums along that stretch, drawing merchants and rail-guards.',
        terrains: ['valley', 'marsh_edge', 'hills', 'rising_hills', 'descending_mountain', 'coastal_uplands', 'badlands', 'desert', 'tundra', 'ruined_expanse']
    },
    proving_grounds: {
        id: 'proving_grounds',
        label: 'Imperial Proving Grounds',
        hook: 'An intact Imperial garrison-colosseum where combat-obsessed Immortals grind duels, tournaments, and prestige classes.',
        rumor: 'Immortals are heading that way in droves for an old Imperial arena where duelists test builds and hunt combat classes.',
        terrains: ['valley', 'hills', 'rising_hills', 'descending_mountain', 'floating_city', 'far_coast', 'badlands', 'desert', 'sky_islands', 'ruined_expanse']
    },
    customs_bazaar: {
        id: 'customs_bazaar',
        label: 'Gilded Customs-Bazaar',
        hook: 'A neutral smuggling and auction metropolis built inside a colossal Imperial trade-vault; packed with brokers and guilds.',
        rumor: 'Merchants whisper about a massive free-trade vault ahead where anything salvaged from the old empire can be bought or fenced.',
        terrains: ['valley', 'coast', 'ocean', 'floating_city', 'archipelago', 'far_coast', 'desert', 'sky_islands', 'ruined_expanse', 'subterranean']
    },
    forge_caldera: {
        id: 'forge_caldera',
        label: 'Ashen Forge-Caldera',
        hook: 'Imperial thermal heat-sinks tapped into active volcanic or deep-earth vents, now worked by stubborn smith-clans.',
        rumor: 'Miners speak of steaming geothermal vents tapped by old Imperial heat-sinks, where smith-clans hammer heavy metal.',
        terrains: ['karst', 'rising_hills', 'mountain', 'snowline', 'high_mountain', 'descending_mountain', 'ashlands', 'badlands', 'subterranean']
    },
    sky_arcology: {
        id: 'sky_arcology',
        label: 'Unfallen Sky-Arcology',
        hook: 'An Imperial lift-engine citadel that never dropped, now overgrown into terraced wind-gardens and glider docks.',
        rumor: 'Scouts swear an old Imperial sky-citadel still floats above that route, reachable by lift-towers or an intact Transit Arch.',
        transitBridge: 'a working Pre-Calamity lift-tower or intact Transit Arch',
        terrains: ['mountain', 'high_mountain', 'coastal_uplands', 'coast', 'ocean', 'floating_city', 'archipelago', 'sky_islands']
    },
    harvest_conservatory: {
        id: 'harvest_conservatory',
        label: 'Aether-Harvest Conservatory',
        hook: 'Working Imperial weather-spires keeping an impossible terraced orchard and valley in eternal mild bloom.',
        rumor: 'Peddlers carry out-of-season fruit from terraced orchards kept warm year-round by humming Imperial weather-spires.',
        terrains: ['valley', 'hills', 'descending_mountain', 'coastal_uplands', 'far_coast', 'deep_forest', 'jungle', 'sky_islands', 'desert']
    },
    sunken_aqueduct: {
        id: 'sunken_aqueduct',
        label: 'Sunken Aqueduct Metropolis',
        hook: 'Half-drowned Pre-Calamity viaduct city where scavengers, merchants, and boat-guilds live on the upper arches.',
        rumor: 'Boatmen talk of a flooded Imperial viaduct city ahead where whole neighborhoods cling to the dry upper arches.',
        terrains: ['marsh_edge', 'marsh', 'coast', 'ocean', 'archipelago', 'far_coast', 'jungle', 'ruined_expanse']
    },
    glass_dome_deepway: {
        id: 'glass_dome_deepway',
        label: 'Glass-Dome Deepway',
        hook: 'Intact pressurized Imperial transit-domes beneath the water or deep karst, tended by locals who adapted to the dark.',
        rumor: 'Salvagers mention glowing Imperial transit-domes sealed beneath the depths, entered through an old sea-lock or Transit Arch.',
        transitBridge: 'a pressurized Pre-Calamity sea-lock or intact Transit Arch',
        terrains: ['karst', 'coast', 'ocean', 'floating_city', 'underwater', 'subterranean', 'tundra']
    },
    bone_shipyard: {
        id: 'bone_shipyard',
        label: 'Leviathan Bone-Shipyard',
        hook: 'A rugged salvage port built around the half-dismantled hull of a colossal Pre-Calamity dreadnought or sky-barge.',
        rumor: 'Shipwrights are stripping ribs off a beached Imperial dreadnought down that way—loud, rough, and crawling with salvagers.',
        terrains: ['marsh_edge', 'coast', 'ocean', 'archipelago', 'far_coast', 'desert', 'ashlands', 'sky_islands']
    },
    dead_megalopolis: {
        id: 'dead_megalopolis',
        label: 'Dead-Empire Megalopolis',
        hook: 'Towering, hollow Pre-Calamity skyline where scavenger-clans camp in the lobbies and Immortals raid the upper floors.',
        rumor: 'Treasure-hunters say an intact dead-empire skyline rises beyond the next ridge, full of hollow towers and deep salvage.',
        terrains: ['valley', 'marsh_edge', 'hills', 'descending_mountain', 'coastal_uplands', 'far_coast', 'ruined_expanse', 'blight_wastes', 'desert', 'jungle']
    },
    witnesses_enclave: {
        id: 'witnesses_enclave',
        label: "The Witnesses' Enclave",
        hook: 'Long-lived or adapted peoples who actually remember what the Calamity broke—hoarding intact archives and guarding sealed vaults.',
        rumor: 'Old-timers speak of a guarded enclave ahead held by folk who still remember the Calamity and keep the old archives locked tight.',
        terrains: ['valley', 'marsh_edge', 'marsh', 'karst', 'high_mountain', 'underwater', 'archipelago', 'deep_forest', 'tundra', 'sky_islands', 'subterranean', 'ruined_expanse']
    },
    mana_blight_basin: {
        id: 'mana_blight_basin',
        label: 'Quarantined Mana-Blight Basin',
        hook: 'A cracked Imperial reactor leaking mutated ecology and lucrative, dangerous anomalies; attracts weird class-hunters.',
        rumor: 'Wardens warn of a warped basin ahead where a cracked Imperial core twisted the wildlife—dangerous, weird, and lucrative.',
        terrains: ['marsh_edge', 'marsh', 'karst', 'snowline', 'underwater', 'far_coast', 'blight_wastes', 'ashlands', 'jungle', 'subterranean']
    },
    flesh_sculptors_spire: {
        id: 'flesh_sculptors_spire',
        label: "Flesh-Sculptors' Spire",
        hook: 'Still-functioning Imperial medical and chimera labs run by eccentric healers, alchemists, and body-modders.',
        rumor: 'Rumors point to an old Imperial apothecary spire ahead where eccentric alchemists and body-modders trade strange tonics.',
        terrains: ['marsh_edge', 'marsh', 'karst', 'mountain', 'coastal_uplands', 'underwater', 'jungle', 'blight_wastes', 'subterranean', 'deep_forest']
    },
    chronos_observatory: {
        id: 'chronos_observatory',
        label: 'Chronos-Observatory Citadel',
        hook: 'An intact Imperial star-chart and weather observatory where time and light feel slightly off; a magnet for scholar Immortals.',
        rumor: 'Scholars are trekking toward a gleaming Imperial observatory ahead where the clocks run strange and old star-charts still turn.',
        terrains: ['mountain', 'snowline', 'high_mountain', 'floating_city', 'underwater', 'sky_islands', 'desert', 'tundra', 'badlands']
    }
};

export const WORLD_ZONE_OVERRIDES = {
    1: {
        profile: 'valley',
        flavorId: 'frontier',
        regionName: 'Thornhaven Valley',
        settlementName: 'Thornhaven',
        settlementNameEstablished: true
    }
};

export const ONWARD_DIRECTIONS = ['East', 'North', 'Northeast', 'West', 'Northwest'];

/*
 * Regional map layout masks.
 *
 * # = guaranteed traversable interior location.
 * . = unused space available for procedural edge growth.
 *
 * Each mask contains 23 orthogonally connected interior locations.
 * The generator adds 0–4 locations and three independent Border
 * leaves, preserving the existing 26–30 location regional budget.
 *
 * These are geographical starting shapes. The world seed determines
 * orientation, additional branches, settlement position, border
 * attachment, terrain distribution and event placement.
 */
export const REGION_LAYOUTS = {
    radial: {
        label: 'Open countryside',
        masks: [
            [
                '....#....',
                '.##.#.##.',
                '..#####..',
                '..#...#..',
                '.#######.',
                '.#..#..#.'
            ],
            [
                '...#.#...',
                '.###.###.',
                '...###...',
                '.#######.',
                '...#.#...',
                '..##.#...'
            ]
        ]
    },

    corridor: {
        label: 'Winding passage',
        masks: [
            [
                '##.....##',
                '.###.###.',
                '...###...',
                '....#....',
                '..###....',
                '.##.###..',
                '......#..'
            ],
            [
                '.###.....',
                '.#.###...',
                '...#.###.',
                '.###...#.',
                '.#...###.',
                '.####....'
            ]
        ]
    },

    clustered: {
        label: 'Connected pockets',
        masks: [
            [
                '###...###',
                '###...###',
                '..#####..',
                '....#....',
                '...###...',
                '...##....'
            ],
            [
                '##.......',
                '###...###',
                '.#....###',
                '.######..',
                '....#....',
                '...###...',
                '...#.....'
            ]
        ]
    }
};

/*
 * Broad terrain identities are player-visible geographical facts.
 * They carry no hidden mechanical information about discoveries,
 * quest placement, enemies, treasure or instance entrances.
 *
 * Glyphs are deliberately monochrome symbols for SVG rendering.
 * Colors identify terrain independently from the existing quest,
 * rumor, encounter and exploration-state colors.
 */
export const REGION_TERRAINS = {
    meadow: {
        label: 'Open grassland',
        glyph: '·',
        color: '#91b96b',
        names: ['Open Meadow', 'Grassland', 'Windblown Field', 'Long Grass']
    },

    forest: {
        label: 'Woodland',
        glyph: '♠',
        color: '#4eaa73',
        names: ['Wooded Trail', 'Forest Hollow', 'Old Woodland', 'Sheltered Grove']
    },

    farmland: {
        label: 'Cultivated ground',
        glyph: '≡',
        color: '#c9b46a',
        names: ['Field Boundary', 'Cultivated Terrace', 'Pasture Track', 'Orchard Road']
    },

    river: {
        label: 'Riverbank and shallows',
        glyph: '≈',
        color: '#4ba9dd',
        names: ['Riverbank', 'Gravel Ford', 'Shallow Crossing', 'Riverside Track']
    },

    marsh: {
        label: 'Marshland',
        glyph: '≋',
        color: '#6cae9b',
        names: ['Reed Bed', 'Marsh Crossing', 'Sodden Track', 'Waterlogged Hollow']
    },

    swamp: {
        label: 'Deep swamp',
        glyph: '≋',
        color: '#82964e',
        names: ['Blackwater Pool', 'Drowned Woodland', 'Peat Basin', 'Sunken Causeway']
    },

    hills: {
        label: 'Rolling hills',
        glyph: '∩',
        color: '#b5a16e',
        names: ['Rolling Hills', 'Grassy Ridge', 'Hilltop', 'Sheltered Slope']
    },

    cliff: {
        label: 'Rocky escarpment',
        glyph: '▲',
        color: '#ac957f',
        names: ['Rocky Escarpment', 'Broken Ridge', 'Cliffside Trail', 'Stone Shelf']
    },

    mountain: {
        label: 'Mountain terrain',
        glyph: '▲',
        color: '#aab4c5',
        names: ['Mountain Pass', 'Exposed Ridge', 'Craggy Ascent', 'High Saddle']
    },

    snow: {
        label: 'Snowfields',
        glyph: '✳',
        color: '#c5e5ff',
        names: ['Snowfield', 'Frozen Pass', 'Snowbound Ridge', 'Windscoured Ice']
    },

    cavern: {
        label: 'Subterranean caverns',
        glyph: '◇',
        color: '#a38bc5',
        names: ['Cavern Shelf', 'Stone Gallery', 'Subterranean Crossing', 'Karst Hollow']
    },

    underground_river: {
        label: 'Subterranean waterway',
        glyph: '≈',
        color: '#648fd5',
        names: ['Underground River', 'Flooded Gallery', 'Cavern Shore', 'Dripping Causeway']
    },

    coast: {
        label: 'Shoreline',
        glyph: '≈',
        color: '#5ebed2',
        names: ['Tidal Shore', 'Shingle Beach', 'Coastal Inlet', 'Saltwater Flats']
    },

    island: {
        label: 'Island terrain',
        glyph: '◒',
        color: '#7ebd86',
        names: ['Island Landing', 'Island Interior', 'Sheltered Cove', 'Island Ridge']
    },

    ocean: {
        label: 'Open water',
        glyph: '≈',
        color: '#477fce',
        names: ['Open Crossing', 'Sea Passage', 'Deepwater Route', 'Offshore Channel']
    },

    reef: {
        label: 'Reef and shallows',
        glyph: '≋',
        color: '#47b8b5',
        names: ['Reef Passage', 'Coral Shelf', 'Shallow Lagoon', 'Submerged Ridge']
    },

    deepwater: {
        label: 'Submerged territory',
        glyph: '≋',
        color: '#637ad0',
        names: ['Submerged Passage', 'Deepwater Basin', 'Undersea Ridge', 'Seabed Crossing']
    },

    imperial: {
        label: 'Exposed Imperial infrastructure',
        glyph: '▦',
        color: '#c29865',
        names: ['Imperial Causeway', 'Old Conduit Road', 'Broken Terrace', 'Weathered Foundation']
    },

    urban: {
        label: 'Built-up district',
        glyph: '▥',
        color: '#bb9e81',
        names: ['Outer District', 'Terraced Walkway', 'Connecting Arcade', 'Elevated Thoroughfare']
    },

    desert: {
        label: 'Arid dunes and flats',
        glyph: '∴',
        color: '#d9a85c',
        names: ['Dune Flats', 'Sunbaked Basin', 'Wind-Scoured Ridge', 'Alkali Pan']
    },

    badlands: {
        label: 'Canyons and mesas',
        glyph: '△',
        color: '#c87956',
        names: ['Canyon Floor', 'Ochre Mesa', 'Eroded Gorge', 'Shattered Rim']
    },

    oasis: {
        label: 'Dry-country spring',
        glyph: '♣',
        color: '#4bc99c',
        names: ['Spring Basin', 'Shaded Wellhead', 'Palm Hollow', 'Cistern Terrace']
    },

    jungle: {
        label: 'Dense rainforest',
        glyph: '♣',
        color: '#38a862',
        names: ['Canopy Trail', 'Overgrown Hollow', 'Vine-Choked Ravine', 'Steaming Glade']
    },

    ashland: {
        label: 'Volcanic ash and basalt',
        glyph: '▒',
        color: '#9a8b84',
        names: ['Basalt Shelf', 'Ash Flats', 'Cinder Ridge', 'Fumarole Vent']
    },

    blight: {
        label: 'Aether-warped ground',
        glyph: '※',
        color: '#b874d8',
        names: ['Warped Basin', 'Crystallized Flat', 'Cracked Conduit Field', 'Static Hollow']
    },

    ruins: {
        label: 'Dead-empire ruins',
        glyph: '▤',
        color: '#b89c78',
        names: ['Ruined Concourse', 'Shattered Plaza', 'Hollow Tower Base', 'Collapsed Overpass']
    },

    tundra: {
        label: 'Frozen steppe',
        glyph: '∷',
        color: '#9dbcd4',
        names: ['Permafrost Flat', 'Lichen Steppe', 'Frost-Heaved Track', 'Windblown Moor']
    },

    sky_isle: {
        label: 'Floating island terrain',
        glyph: '☁',
        color: '#8fd3ff',
        names: ['Sky-Isle Meadow', 'Drifting Shelf', 'Rimrock Promontory', 'Lift-Core Terrace']
    },

    sky_bridge: {
        label: 'Sky-span and air-dock',
        glyph: '═',
        color: '#7ec8e3',
        names: ['Cloud-Span Crossing', 'Chain-Bridge Causeway', 'Glider Pier', 'Suspended Walkway']
    },

    kelp_forest: {
        label: 'Submerged kelp forest',
        glyph: 'Ψ',
        color: '#3ca389',
        names: ['Kelp Canopy', 'Current-Swept Grove', 'Sunken Meadow', 'Sea-Floor Clearing']
    },

    trench: {
        label: 'Abyssal trench',
        glyph: '▽',
        color: '#4d63b8',
        names: ['Trench Rim', 'Lantern-Lit Ledge', 'Deep Chasm Wall', 'Sunken Causeway']
    }
};

/*
 * Geography determines possible topographies and terrain palettes.
 * Repeated layout IDs weight selection without another RNG system.
 *
 * Terrain lists deliberately describe traversable environments.
 * Deep water, caverns, sky-spans and sea routes are legitimate travel
 * geography in Aethermoor and do not introduce movement restrictions.
 */
export const REGION_GEOGRAPHY_PROFILES = {
    valley: {
        layouts: ['radial', 'radial', 'clustered'],
        terrains: ['meadow', 'forest', 'river', 'farmland', 'hills']
    },
    marsh_edge: {
        layouts: ['radial', 'clustered', 'corridor'],
        terrains: ['marsh', 'forest', 'river', 'meadow']
    },
    marsh: {
        layouts: ['clustered', 'corridor', 'clustered'],
        terrains: ['swamp', 'marsh', 'river', 'forest']
    },
    karst: {
        layouts: ['corridor', 'clustered', 'corridor'],
        terrains: ['cavern', 'underground_river', 'cliff', 'imperial']
    },
    hills: {
        layouts: ['radial', 'corridor', 'radial'],
        terrains: ['hills', 'meadow', 'forest', 'cliff']
    },
    rising_hills: {
        layouts: ['corridor', 'radial', 'clustered'],
        terrains: ['hills', 'cliff', 'forest', 'mountain']
    },
    mountain: {
        layouts: ['corridor', 'corridor', 'clustered'],
        terrains: ['mountain', 'cliff', 'hills', 'forest']
    },
    snowline: {
        layouts: ['corridor', 'clustered', 'corridor'],
        terrains: ['mountain', 'snow', 'cliff', 'forest']
    },
    high_mountain: {
        layouts: ['corridor', 'corridor', 'clustered'],
        terrains: ['snow', 'mountain', 'cliff']
    },
    descending_mountain: {
        layouts: ['corridor', 'radial', 'clustered'],
        terrains: ['mountain', 'hills', 'forest', 'river']
    },
    coastal_uplands: {
        layouts: ['radial', 'corridor', 'clustered'],
        terrains: ['hills', 'cliff', 'coast', 'meadow']
    },
    coast: {
        layouts: ['corridor', 'clustered', 'radial'],
        terrains: ['coast', 'hills', 'forest', 'river']
    },
    ocean: {
        layouts: ['clustered', 'corridor'],
        terrains: ['ocean', 'island', 'reef']
    },
    floating_city: {
        layouts: ['clustered', 'radial'],
        terrains: ['urban', 'ocean', 'imperial', 'island']
    },
    underwater: {
        layouts: ['clustered', 'corridor'],
        terrains: ['deepwater', 'reef', 'kelp_forest', 'trench', 'imperial']
    },
    archipelago: {
        layouts: ['clustered', 'clustered', 'corridor'],
        terrains: ['island', 'ocean', 'reef', 'coast']
    },
    far_coast: {
        layouts: ['radial', 'clustered', 'corridor'],
        terrains: ['coast', 'forest', 'hills', 'meadow']
    },
    desert: {
        layouts: ['radial', 'corridor', 'clustered'],
        terrains: ['desert', 'badlands', 'oasis', 'imperial']
    },
    badlands: {
        layouts: ['corridor', 'clustered', 'corridor'],
        terrains: ['badlands', 'cliff', 'desert', 'cavern', 'imperial']
    },
    deep_forest: {
        layouts: ['clustered', 'radial', 'corridor'],
        terrains: ['forest', 'river', 'hills', 'meadow', 'imperial']
    },
    jungle: {
        layouts: ['clustered', 'corridor', 'clustered'],
        terrains: ['jungle', 'river', 'marsh', 'cliff', 'imperial']
    },
    ashlands: {
        layouts: ['corridor', 'clustered', 'corridor'],
        terrains: ['ashland', 'cliff', 'mountain', 'cavern', 'imperial']
    },
    blight_wastes: {
        layouts: ['clustered', 'corridor', 'radial'],
        terrains: ['blight', 'ruins', 'imperial', 'cliff', 'ashland']
    },
    ruined_expanse: {
        layouts: ['clustered', 'radial', 'corridor'],
        terrains: ['ruins', 'urban', 'imperial', 'meadow', 'river']
    },
    tundra: {
        layouts: ['radial', 'corridor', 'radial'],
        terrains: ['tundra', 'snow', 'hills', 'river', 'imperial']
    },
    sky_islands: {
        layouts: ['clustered', 'clustered', 'corridor'],
        terrains: ['sky_isle', 'sky_bridge', 'meadow', 'cliff', 'imperial']
    },
    subterranean: {
        layouts: ['corridor', 'clustered', 'corridor'],
        terrains: ['cavern', 'underground_river', 'blight', 'imperial', 'urban']
    }
};

/*
 * Equipment stat profiles across all 13 crew slots (including
 * Keystone Trinket slots `tansy.neck` and `qtik.amulet`).
 *
 * `atk`, `def`, `hp` and `luk` are output units per raw gear point
 * before the bounded finish adjustment is applied.
 *
 * The profile keeps each character's role clear:
 * - Tansy remains Finesse/ATK-oriented.
 * - Q'tik remains DEF-oriented.
 * - Both characters receive a smaller secondary survivability benefit.
 *
 * Chest and trousers remain HP-heavy Tansy slots.
 */
export const ORDINARY_GEAR_PROFILES = {
    tansy: {
        weapon: {
            atk: 2,
            hp: 1
        },
        gloves: {
            atk: 1,
            hp: 1
        },
        chest: {
            hp: 5,
            luk: 1
        },
        trousers: {
            hp: 5,
            luk: 1
        },
        headgear: {
            hp: 5,
            luk: 0.5
        },
        boots: {
            luk: 1,
            hp: 2
        },
        neck: {
            luk: 1,
            hp: 2
        },
        ring1: {
            luk: 1,
            hp: 2
        },
        ring2: {
            luk: 1,
            hp: 2
        }
    },

    qtik: {
        ring1: {
            def: 2,
            hp: 5
        },
        ring2: {
            def: 2,
            hp: 5
        },
        amulet: {
            def: 2,
            hp: 5
        },
        wristCuffs: {
            def: 2,
            hp: 5
        }
    }
};


/*
 * A small quality spread makes same-rarity, same-slot drops worth
 * comparing without allowing a high-roll Common to routinely beat a
 * low-roll Rare.
 *
 * The default quality roll is 2, which produces the profile's normal
 * result. Existing deterministic callers that do not provide a quality
 * roll use that normal result.
 */
export const GEAR_QUALITY_MULTIPLIERS = {
    1: 0.90,
    2: 1.00,
    3: 1.05,
    4: 1.10
};

/*
 * AETHER MATRIX CATALOG
 *
 * Universal mimetic aetherwork materials. A Matrix has no owner,
 * slot, finish, ability or recipe restriction beyond its rarity.
 *
 * Common material is supplied locally by the Blacksmith and never
 * enters the crew's Matrix inventory.
 *
 * Physical Matrices retain their established raw stat permanently.
 * Rarity and raw stat together determine stack identity.
 *
 * Commission and reclamation values are balancing constants, not
 * permanent properties of acquired materials.
 *
 * Legendary is reserved for future progression. Its presence in
 * the catalog does not authorize generation or commissioning.
 */
export const AETHER_MATRIX_CATALOG = {
    common: {
        id: 'common',
        rank: 1,
        enabled: true,
        suppliedBySmith: true,
        supportsKeystone: false,
        commissionPerStat: 6,
        resalePerStat: 0
    },

    uncommon: {
        id: 'uncommon',
        rank: 2,
        enabled: true,
        suppliedBySmith: false,
        supportsKeystone: true,
        commissionPerStat: 6,
        resalePerStat: 3
    },

    rare: {
        id: 'rare',
        rank: 3,
        enabled: true,
        suppliedBySmith: false,
        supportsKeystone: true,
        commissionPerStat: 7,
        resalePerStat: 4
    },

    epic: {
        id: 'epic',
        rank: 4,
        enabled: true,
        suppliedBySmith: false,
        supportsKeystone: true,
        commissionPerStat: 8,
        resalePerStat: 5
    },

    legendary: {
        id: 'legendary',
        rank: 5,
        enabled: false,
        suppliedBySmith: false,
        supportsKeystone: true,
        commissionPerStat: 10,
        resalePerStat: 0
    }
};

/*
 * Equipment identity is versioned independently from regional
 * progression and world geography. Introducing equipment provenance
 * must never regenerate the world or change saved item allocations.
 */
export const EQUIPMENT_IDENTITY_VERSION = 1;

/*
 * Blacksmith economic rules.
 *
 * Equipment reclamation and Matrix reclamation are distinct:
 * an integrated Matrix cannot be removed intact and resold.
 *
 * Refitting credits the previous equipment's ordinary reclamation
 * value against the new commission, subject to a minimum labor
 * charge. Excess credit is lost rather than paid out as silver.
 *
 * Percentage values use whole percentages.
 */
export const BLACKSMITH_RULES = {
    equipmentResalePerStat: 2,
    minimumRefitLaborPct: 20,
    minimumLaborSilver: 1
};

/*
 * UNIFIED TREASURE REWARD TABLES
 *
 * Category-first treasure selection. Each source rolls exactly one
 * category; the treasure generator then constructs the matching
 * reward. Crew-wearable equipment is deliberately absent from every
 * table: adventuring supplies materials and merchandise, while the
 * Blacksmith manufactures wearable equipment from Aether Matrices.
 *
 * Weights are whole percentages and must total 100. Silver and curio
 * entries carry their value rolls as { dice, base }, multiplied by
 * the originating region's economic tier.
 *
 * merchandiseRarity selects the historical rarity profiles used for
 * off-class equipment and Skill Tomes:
 * - 'wild':  one 1-6 rarity roll.
 * - 'elite': one 1-10 roll; rare on 1-3, uncommon otherwise.
 *
 * matrixBonus describes how achievement percentage-point bonuses
 * REDISTRIBUTE an existing table. Points move one at a time from the
 * listed donors (in order, down to zero weight) to the listed
 * recipients (round-robin). A bonus never adds treasure rolls or
 * pushes a table beyond 100%. Skill Tomes and empty results are
 * protected and can never serve as donors.
 */
export const TREASURE_TABLES = {
    pack: {
        id: 'pack',
        label: 'Ordinary Pack',
        entries: [
            { category: 'nothing', weight: 90 },
            { category: 'off_class', weight: 5 },
            { category: 'matrix_uncommon', weight: 4 },
            { category: 'skill_tome', weight: 1 }
        ],
        merchandiseRarity: 'wild'
    },

    elite: {
        id: 'elite',
        label: 'Elite',
        entries: [
            { category: 'matrix_uncommon', weight: 50 },
            { category: 'matrix_rare', weight: 30 },
            { category: 'off_class', weight: 15 },
            { category: 'skill_tome', weight: 5 }
        ],
        merchandiseRarity: 'elite'
    },

    boss: {
        id: 'boss',
        label: 'Regional Boss',
        entries: [
            { category: 'matrix_epic', weight: 100 }
        ]
    },

    instance_chest: {
        id: 'instance_chest',
        label: 'Instance Chest',
        entries: [
            { category: 'curio_rare', weight: 25, value: { dice: 6, base: 9 } },
            { category: 'silver', weight: 20, silver: { dice: 6, base: 5 } },
            { category: 'matrix_uncommon', weight: 25 },
            { category: 'matrix_rare', weight: 10 },
            { category: 'off_class', weight: 15 },
            { category: 'skill_tome', weight: 5 }
        ],
        merchandiseRarity: 'wild',
        matrixBonus: {
            donors: ['silver', 'curio_rare'],
            recipients: ['matrix_uncommon', 'matrix_rare']
        }
    },

    boss_chest: {
        id: 'boss_chest',
        label: 'Boss Vault',
        entries: [
            { category: 'matrix_rare', weight: 100 }
        ]
    },

    hidden_cache: {
        id: 'hidden_cache',
        label: 'Hidden Cache',
        entries: [
            { category: 'curio_common', weight: 40, value: { dice: 5, base: 3 } },
            { category: 'curio_rare', weight: 20, value: { dice: 6, base: 9 } },
            { category: 'consumable', weight: 20 },
            { category: 'silver', weight: 10, silver: { dice: 4, base: 2 } },
            { category: 'matrix_uncommon', weight: 7 },
            { category: 'matrix_rare', weight: 2 },
            { category: 'skill_tome', weight: 1 }
        ],
        merchandiseRarity: 'wild',
        matrixBonus: {
            donors: ['curio_common', 'consumable'],
            recipients: ['matrix_uncommon', 'matrix_rare']
        }
    }
};

/*
 * BLACKSMITH EQUIPMENT FINISHES
 *
 * Finishes select existing gearAllocation() outcomes. They do not
 * introduce a second stat-generation formula or an additional
 * random quality roll.
 *
 * Standard is always available. Other finishes are permanent
 * System privileges unlocked through achievements.
 *
 * The qualityRoll values preserve compatibility with existing
 * equipment allocations and historical saved items.
 *
 * Commission percentages describe the total labor multiplier,
 * not an additional surcharge to apply on top of that number.
 *
 * All crew equipment slots, including Keystone Trinkets, use the
 * same unlocked finishes and duplicate-allocation suppression.
 */
export const EQUIPMENT_FINISHES = {

    standard: {
        id: 'standard',
        label: 'Standard',
        qualityRoll: 2,
        pricePct: 100,
        alwaysAvailable: true,
        description: 'Balanced allocation for this equipment slot.'
    },

    reinforced: {
        id: 'reinforced',
        label: 'Reinforced',
        qualityRoll: 1,
        pricePct: 120,
        alwaysAvailable: false,
        description: 'Favors maximum HP over the primary attribute.'
    },

    specialized: {
        id: 'specialized',
        label: 'Specialized',
        qualityRoll: 3,
        pricePct: 120,
        alwaysAvailable: false,
        description: 'Favors the primary attribute over maximum HP.'
    },

    superior: {
        id: 'superior',
        label: 'Superior',
        qualityRoll: 4,
        pricePct: 150,
        alwaysAvailable: false,
        description: 'Improves the overall equipment allocation.'
    }
};

/*
 * PERMANENT SYSTEM PRIVILEGES
 *
 * Existing flat combat rewards remain directly on achievement.bonus.
 * Non-combat privileges occupy achievement.bonus.privileges.
 * One-time payments occupy achievement.bonus.once.
 *
 * Examples of the supported reward structure:
 *
 * {
 *     hp: 5,
 *     privileges: {
 *         combatXpPct: 2,
 *         chestMatrixPoints: 3,
 *         finishes: ['reinforced', 'specialized']
 *     },
 *     once: {
 *         silver: 10,
 *         consumables: [
 *             { id: 'basic_health_potion', quantity: 2 }
 *         ]
 *     }
 * }
 *
 * Percentage values are whole percentages, not decimal fractions.
 * Probability modifiers are percentage POINTS, not multipliers.
 *
 * Caps are balancing safeguards for future catalog expansion.
 * They are not individual achievement reward amounts.
 *
 * Nothing in this catalog creates campaign state, grants an item,
 * spends silver, advances RNG or changes an existing achievement.
 */
export const ACHIEVEMENT_PRIVILEGES = {
    allXpPct: {
        label: 'All XP',
        unit: 'percent',
        cap: 15,
        category: 'progression'
    },

    combatXpPct: {
        label: 'Combat XP',
        unit: 'percent',
        cap: 25,
        category: 'progression'
    },

    contractXpPct: {
        label: 'Contract XP',
        unit: 'percent',
        cap: 25,
        category: 'progression'
    },

    landmarkXpPct: {
        label: 'Landmark XP',
        unit: 'percent',
        cap: 40,
        category: 'progression'
    },

    chestMatrixPoints: {
        label: 'Instance Chest Matrix chance',
        unit: 'percentage_points',
        cap: 15,
        category: 'treasure'
    },

    cacheMatrixPoints: {
        label: 'Hidden Cache Matrix chance',
        unit: 'percentage_points',
        cap: 15,
        category: 'treasure'
    },

    commissionDiscountPct: {
        label: 'Blacksmith commission discount',
        unit: 'percent',
        cap: 20,
        category: 'blacksmith'
    },

    matrixResalePct: {
        label: 'Matrix resale value',
        unit: 'percent',
        cap: 25,
        category: 'blacksmith'
    },

    curioResalePct: {
        label: 'Curio sale value',
        unit: 'percent',
        cap: 30,
        category: 'commerce'
    },

    biddingWarPct: {
        label: 'Bidding War proceeds',
        unit: 'percent',
        cap: 25,
        category: 'commerce'
    },

    extraTradeListings: {
        label: 'Aether-Net listing capacity',
        unit: 'count',
        cap: 3,
        category: 'commerce'
    },

    extraRumors: {
        label: 'Concurrent rumor capacity',
        unit: 'count',
        cap: 2,
        category: 'exploration'
    },

    startingRepSteps: {
        label: 'Starting reputation steps',
        unit: 'count',
        cap: 3,
        category: 'reputation'
    }
};

/*
 * Combined limits apply after additive bonuses from different
 * sources have been assembled.
 *
 * Base capacities are shared by the engine and future UI readouts.
 * Never duplicate these numbers in new capacity checks.
 */
export const SYSTEM_PRIVILEGE_RULES = {
    maxCombinedXpPct: 50,
    maxCombinedSmithDiscountPct: 30,

    baseTradeListings: 3,
    baseConcurrentRumors: 2
};

export const SKILL_TOME_CATALOG = {
    martial: {
        label: 'Martial',
        skills: [
            'Shield Bash', 'Twin Fang Strike', 'Riposte',
            'Sundering Blow', 'Piercing Shot', 'Whirlwind',
            'Quick Draw', 'Vaulting Strike', 'Iron Stance',
            'Disarming Cut', 'Volley', 'Shoulder Charge'
        ]
    },
    arcane: {
        label: 'Arcane',
        skills: [
            'Chain Lightning', 'Mana Barrier', 'Blink',
            'Flame Lance', 'Stone Skin', 'Arcane Sight',
            'Gravity Well', 'Frost Nova', 'Lightweaving',
            'Spectral Hand', 'Wind Step', 'Aether Binding'
        ]
    },
    life_skill: {
        label: 'Life Skill',
        skills: [
            'Alchemy', 'Blacksmithing', 'Herbalism',
            'Cooking', 'Fishing', 'Cartography',
            'Leatherworking', 'Enchanting', 'Mining',
            'Jewelry Crafting', 'Tailoring', 'Artificing'
        ]
    }
};

export const SKILL_TOME_PROFICIENCIES = {
    common: 'Novice',
    uncommon: 'Apprentice',
    rare: 'Journeyman',
    epic: 'Expert',
    legendary: 'Master'
};

/*
 * OFF-CLASS MERCHANDISE CATALOG
 *
 * Trade goods for classes the crew cannot play. These are never
 * crew-wearable equipment: they carry `classRestricted: true`, occupy
 * no equipment slot, and exist as Aether-Net merchandise and pawn
 * fodder. `slot` is a cosmetic trade classification only; `skill_tome`
 * entries are filtered into the Skill Tome construction branch, which
 * overrides name and restriction with the rolled tome identity.
 */
export const OFF_CLASS_LOOT = [
    { slot: 'weapon',   restriction: 'Greatblade' },
    { slot: 'weapon',   restriction: 'Warhammer' },
    { slot: 'weapon',   restriction: 'Bow' },
    { slot: 'weapon',   restriction: 'Staff' },
    { slot: 'chest',    restriction: 'Cuirass' },
    { slot: 'chest',    restriction: 'Robe' },
    { slot: 'headgear', restriction: 'Helm' },
    { slot: 'gloves',   restriction: 'Gauntlets' },
    { slot: 'boots',    restriction: 'Boots' },
    { slot: 'skill_tome', restriction: 'Skill Tome' }
];

export const KEYSTONE_TRINKETS = {
    tansy: [
        {
            id: 'magpie_fang',
            name: 'Magpie’s Fang',
            summary: 'Victory: Shadow-Weasels accumulate hidden Aether Matrix salvage (FIN-scaled; Tansy standing at victory)'
        },
        {
            id: 'umbral_ward',
            name: 'Umbral Ward',
            summary: '1/turn: sacrifices 1 loose weasel to absorb damage aimed at Tansy'
        }
    ],

    qtik: [
        {
            id: 'thorns_ward',
            name: 'Thorns Ward',
            summary: '1/turn: reflects DEF-scaled damage on first frontline hit'
        },
        {
            id: 'permafrost_seal',
            name: 'Permafrost Seal',
            summary: '+1 Ice Patch/fight; Ice Patch suppresses enemy roll-6 spikes on Ex2–3'
        }
    ]
};

/*
 * ACHIEVEMENT REWARD CATALOG — REVISION 1
 *
 * Levels establish natural power. Equipment establishes acquired
 * power. Achievements establish exceptional qualities and permanent
 * System privileges.
 *
 * Reward families on `bonus`:
 * - Flat combat attributes (hp, qtikHp, tansyHp, atk, def, luk) are
 *   deliberately modest for early achievements so incidental unlocks
 *   never amount to a second equipment set. Later chains retain
 *   stronger flat rewards because levels and gear dilute them.
 * - `privileges` are permanent non-combat System benefits, aggregated
 *   and capped by achievementPrivileges() using ACHIEVEMENT_PRIVILEGES.
 * - `once` holds one-time silver or starter consumables, paid only on
 *   a genuinely new unlock and never retroactively for pre-revision
 *   earns.
 *
 * Catalog revisions assume a fresh campaign (see the save
 * compatibility policy in index.js). No in-place HP migration is
 * maintained for revised reward values.
 */

const achDef = (id, title, requirement, blurb, bonus, chain) =>
    ({ id, ...(chain ? { chain } : {}), title, requirement, blurb, bonus });

export const AETHERMOOR_ACHIEVEMENTS = [
    // Combat & Escalation
    achDef('first_blood', 'First Blood', 'Win your first encounter.', 'Every legend starts with somebody swinging first. Mostly you.', { once: { consumables: [{ id: 'basic_health_potion_z1', quantity: 2 }] } }, 'kills'),
    achDef('kills_10', 'Field Clearing', 'Defeat 10 foes.', 'Ten down and the local wildlife is already rethinking its life choices.', { atk: 1 }, 'kills'),
    achDef('kills_50', 'Seasoned Blades', 'Defeat 50 foes.', 'Fifty fights later, you have stopped counting bruises and started counting silver.', { privileges: { combatXpPct: 2 } }, 'kills'),
    achDef('kills_100', 'Centurion', 'Defeat 100 foes.', 'One hundred hostiles cleared. The regional ecology sends its regards.', { atk: 2 }, 'kills'),
    achDef('kills_250', 'Army of None', 'Defeat 250 foes.', 'Two hundred and fifty hostiles cleared. The census takers have stopped asking questions.', { hp: 15, atk: 2 }, 'kills'),
    achDef('elite_1', 'Apex Hunter', 'Defeat your first Elite.', 'Bigger, meaner, and still folded in half.', { atk: 1 }, 'elites'),
    achDef('elite_5', 'Giant Killer', 'Defeat 5 Elites.', 'Regional terrors are starting to look like walking loot bags.', { privileges: { combatXpPct: 3 } }, 'elites'),
    achDef('elite_10', 'Legend Slayer', 'Defeat 10 Elites.', 'Ten regional terrors folded. Their monster unions are filing complaints.', { hp: 10, atk: 2 }, 'elites'),
    achDef('sovereign_down', 'Sovereign Down', 'Defeat your first Zone Boss.', 'You knocked the biggest piece off the board and kept walking.', { hp: 10, atk: 1 }, 'bosses'),
    achDef('boss_3', 'Kingslayer', 'Defeat 3 Zone Bosses.', 'Three regional sovereigns toppled. Word is definitely getting around.', { hp: 15, atk: 2 }, 'bosses'),
    achDef('boss_5', 'Crownbreaker', 'Defeat 5 Zone Bosses.', 'Five apex terrors erased from the map. Nothing left to prove.', { hp: 20, atk: 2, def: 1 }, 'bosses'),
    achDef('boss_10', 'Worldbreaker', 'Defeat 10 Zone Bosses.', 'Ten apex sovereigns erased from the map. The throne room is empty and it is your fault.', { hp: 25, atk: 3, def: 1 }, 'bosses'),
    achDef('untouchable', 'Untouchable', 'Win a fight against an Elite or Boss taking 0 total HP damage.', 'Not a scratch, not a scuff, not even a dry-cleaning bill.', { tansyHp: 5 }),
    achDef('punching_up', 'Punching Up', 'Defeat a foe 5+ levels above your crew level.', 'Recommended level brackets are more of a polite suggestion.', { atk: 1 }, 'punch_up'),
    achDef('severe_disparity', 'Severe Disparity', 'Defeat a foe 10+ levels above your crew level.', 'The System flagged this fight as ill-advised. You won anyway.', { atk: 2, luk: 1 }, 'punch_up'),

    // Daredevil, Tactical & Challenge Chases
    achDef('bring_your_friends', 'Bring Your Friends', 'Defeat a Zone Boss after letting it trigger Call Reinforcements.', 'You could have interrupted the horn. You wanted a bigger audience.', { hp: 10, atk: 1 }),
    achDef('hold_the_line', 'Hold the Line', 'Defeat an Elite or Boss with Q’tik using only Bodyguard.', 'Not a single swing thrown—just a walking wall letting Tansy do the talking.', { qtikHp: 10, def: 1 }),
    achDef('full_swarm', 'Full Swarm', 'Use Surge while missing 3+ loose Shadow-Weasels and win the fight.', 'Knocked the pack down, snapped them right back into the fray.', { atk: 1 }),
    achDef('stampede', 'Stampede', 'Pair Ice Patch and Overrun on the same turn and hit 5+ living foes.', 'Ice underfoot, shadows overhead, nowhere left to stand.', { luk: 1 }),
    achDef('clean_sweep', 'Clean Sweep', 'Defeat 3+ enemy specialists before any of them performs its role action.', 'Three bright ideas shut down before anyone finished casting.', { qtikHp: 5 }),
    achDef('dead_to_rights', 'Dead to Rights', 'Use Visor to defeat a specialist while a guarding Brute remains alive.', 'All that muscle in the front row, and you still found the opening.', { atk: 1 }),
    achDef('blitz', 'Blitz', 'Defeat a higher-level Elite in a single turn.', 'Over before the dust even had time to settle.', { privileges: { combatXpPct: 2 } }),
    achDef('clean_bill', 'Clean Bill of Health', 'Clear 3+ combined debuff stacks in one turn with a Cleansing Tonic.', 'Bitter enough to strip paint, effective enough to strip everything else.', { hp: 5 }),
    achDef('pure_shadow', 'Pure Shadow', 'Win a fight with 2+ active Shadows and 0 loose Shadow-Weasels.', 'All craft, no swarm—pure bound shades doing the heavy lifting.', { tansyHp: 10, atk: 1 }),
    achDef('by_a_hair', 'By a Hair', 'Win a fight with Q’tik or Tansy surviving at 15% HP or less.', 'Walked away on fumes, stubbornness, and pure spite.', { hp: 10, luk: 1 }),
    achDef('dry_powder', 'Dry Powder', 'Defeat a Zone Boss without using any potions or tonics.', 'Saved the good bottles for a real emergency. Again.', { def: 1 }),
    achDef('no_one_left_behind', 'No One Left Behind', 'Win a fight on the same exchange a companion hits 0 HP.', 'Cut it so close the Respawn Stone barely had time to warm up.', { hp: 10 }),
    achDef('iron_stomach', 'Iron Stomach', 'Use 4 potions on one character in a single fight and win.', 'At this point you are more river-reed tonic than person.', { hp: 10 }),
    achDef('tactical_withdrawal', 'Tactical Withdrawal', 'Successfully flee from an encounter.', 'Running away is just advancing in a more survivable direction.', { luk: 1 }),
    achDef('clean_getaway', 'Clean Getaway', 'Successfully flee after a companion hits 0 HP.', 'Live to argue about whose fault that was.', { luk: 1 }),
    achDef('stonebound', 'Stonebound', 'Experience your first Respawn Stone return.', 'Welcome to immortality. The gravel tastes terrible.', { hp: 10 }),

    // Levels (10 through 100)
    ...[10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map(lvl =>
        achDef(`level_${lvl}`, `Tier Mark: Level ${lvl}`, `Reach Level ${lvl}.`, `Level ${lvl} reached. The frontier is starting to look a little smaller.`, { hp: 5, atk: 1 }, 'level')
    ),

    // Exploration, Caches, Chests, Instances, Rumors & Roads
    achDef('zone_2', 'Beyond the Palisade', 'Cross into a new region beyond Thornhaven.', 'Out of the cradle and onto the real road.', { privileges: { allXpPct: 1 } }, 'zone'),
    achDef('zone_5', 'Long Road', 'Reach a Zone 5 region.', 'Five regions deep and your boots are still holding together.', { hp: 10 }, 'zone'),
    achDef('zone_10', 'Deep Frontier', 'Reach a Zone 10 region.', 'Far past the starter corridors where the tourists turn back.', { hp: 15, def: 1 }, 'zone'),
    achDef('zone_15', 'Far Country', 'Reach a Zone 15 region.', 'Fifteen regions deep. The maps back home end well before this point.', { hp: 20, def: 1 }, 'zone'),
    achDef('zone_high_peaks', 'Above the Snowline', 'Reach a mountain snowline or high-mountain region.', 'Thin air, deep snow, and a view that makes the climb worth it.', { hp: 10 }),
    achDef('zone_deep_waters', 'Strange Waters', 'Reach an ocean crossing, floating-city water, or inhabited underwater passage.', 'Sailing routes and drowned corridors that most frontier folk only ever hear about.', { hp: 10, luk: 1 }),
    achDef('off_roader', 'Off-Roader', 'Swerve off the local roads to chart your own destination region.', 'Let somebody else take the recommended route. You brought your own compass.', { luk: 1 }),
    achDef('deja_vu', 'Déjà Vu', 'Enter a Splinter Variant of a regional flavor you have already visited.', 'Same Pre-Calamity bones, completely different locals holding the wrench.', { hp: 5, luk: 1 }),
    achDef('cache_1', 'Sharp Nose', 'Find your first Hidden Cache.', 'Somebody hid that well. Just not well enough.', { luk: 1 }, 'caches'),
    achDef('cache_10', 'Scavenger’s Eye', 'Find 10 Hidden Caches.', 'Ten hidden stashes liberated from ditches, stumps, and loose stones.', { hp: 5, luk: 1 }, 'caches'),
    achDef('cache_50', 'Stashed Away', 'Find 50 Hidden Caches.', 'At this point the continent is basically your personal pantry.', { hp: 10, luk: 1 }, 'caches'),
    achDef('cache_100', 'Nothing Stays Hidden', 'Find 100 Hidden Caches.', 'A hundred secret caches found. Nothing stays buried for long around you.', { hp: 15, luk: 2 }, 'caches'),
    achDef('chest_1', 'First Latch', 'Open your first Instance Chest.', 'Nothing beats the sound of a rusty lid finally giving way.', { privileges: { chestMatrixPoints: 2 } }, 'chests'),
    achDef('chest_10', 'Vault Cracker', 'Open 10 Instance Chests.', 'Ten sealed vaults cracked open and emptied to the floorboards.', { hp: 5, luk: 1 }, 'chests'),
    achDef('chest_50', 'Hoard Breaker', 'Open 50 Instance Chests.', 'Pre-Calamity locks are practically popping open out of politeness.', { hp: 10, luk: 1 }, 'chests'),
    achDef('chest_100', 'Master of Locks', 'Open 100 Instance Chests.', 'One hundred chests looted. If it has a hinge, it belongs to you.', { hp: 15, luk: 2 }, 'chests'),
    achDef('instance_1', 'Into the Dark', 'Enter your first Instance.', 'Wet stone, bad smells, and terrible lighting—must be loot inside.', { once: { consumables: [{ id: 'cleansing_tonic', quantity: 1 }] } }, 'instances'),
    achDef('instance_10', 'Delver', 'Enter 10 distinct Instances.', 'Ten basements, vaults, and ruins explored without losing your nerve.', { hp: 10 }, 'instances'),
    achDef('instance_50', 'Dungeon Regular', 'Enter 50 distinct Instances.', 'You spend more time under hills than most moles.', { hp: 10, def: 1 }, 'instances'),
    achDef('instance_100', 'Underworld Tourist', 'Enter 100 distinct Instances.', 'A hundred ruined doors kicked open across the continent.', { hp: 15, def: 2 }, 'instances'),
    achDef('site_cleared', 'Site Cleared', 'Completely exhaust your first Instance.', 'Every corner checked, every threat down, nothing left breathing.', { privileges: { chestMatrixPoints: 3 } }),
    achDef('off_the_charts', 'Off the Charts', 'Discover a rare Hidden Instance.', 'Not on any road map, and all the better for it.', { privileges: { cacheMatrixPoints: 5 } }),
    achDef('cartographer_1', 'Charted Territory', 'Explore every interior node on a regional overland map.', 'Every road, hollow, and back-country spur mapped out by boot leather.', { hp: 10 }, 'cartographer'),
    achDef('cartographer_3', 'Frontier Surveyor', 'Fully explore 3 regional overland maps.', 'Three full regions mapped corner to corner. Cartographers would pay for your notes.', { hp: 10, luk: 1 }, 'cartographer'),
    achDef('cartographer_5', 'Continental Atlas', 'Fully explore 5 regional overland maps.', 'Five regions charted completely. Very little stays blank around you.', { hp: 15, def: 1, luk: 1 }, 'cartographer'),
    achDef('cartographer_10', 'World Cartographer', 'Fully explore 10 regional overland maps.', 'Ten regions charted corner to corner. Blank space is a personal insult now.', { hp: 20, atk: 1, def: 1 }, 'cartographer'),
    // Historical IDs preserve earned bonuses and legacy investigation credit.
    achDef('trail_sign_1', 'Quite the View', 'Discover your first Landmark.', 'For once, the two of you stopped to admire something without checking whether it dropped loot.', { privileges: { landmarkXpPct: 10 } }, 'landmarks'),
    achDef('trail_sign_10', 'The Scenic Route', 'Discover 10 Landmarks.', 'Ten sights worth remembering. Somehow the shortest road never seems to pass through any of them.', { hp: 10, luk: 1 }, 'landmarks'),
    achDef('trail_sign_25', 'Wish You Were Here', 'Discover 25 Landmarks.', 'Twenty-five wonders of the frontier, and still no reliable way to send a postcard.', { hp: 15, luk: 1 }, 'landmarks'),
    achDef('rumor_1', 'Chasing Whispers', 'Investigate your first traveler rumor.', 'Could be treasure, could be nonsense. Only one way to find out.', { privileges: { extraRumors: 1 } }, 'rumors'),
    achDef('rumor_10', 'Rumor Mill', 'Investigate 10 traveler rumors.', 'Ten roadside tips followed to the bitter—or shiny—end.', { luk: 1 }, 'rumors'),
    achDef('rumor_50', 'Trail Hound', 'Investigate 50 traveler rumors.', 'If somebody whispers about lights in a ditch, you are already walking.', { hp: 10, luk: 1 }, 'rumors'),
    achDef('rumor_100', 'Every Tavern’s Story', 'Investigate 100 traveler rumors.', 'A hundred rumors chased down. Half the gossip is about you now.', { hp: 15, luk: 2 }, 'rumors'),

    // Contracts & Standing
    achDef('rank_d', 'Site Breaker', 'Complete your first Site Contract.', 'Cleared out a fortified nest and walked out in one piece.', { atk: 1 }, 'site_contracts'),
    achDef('rank_c', 'Problem Solver', 'Complete 3 Site Contracts.', 'When a region has a real mess, people start asking for your names.', { privileges: { contractXpPct: 5 } }, 'site_contracts'),
    achDef('rank_b', 'Regional Fixer', 'Complete 6 Site Contracts.', 'Six fortified messes cleaned up. Entire regions now file their problems under your names.', { hp: 15, atk: 1 }, 'site_contracts'),
    achDef('local_fixer', 'Local Fixer', 'Complete an In-Town Contract.', 'Sorted out a settlement headache without even leaving the walls.', { hp: 5, luk: 1 }),
    achDef('quest_1', 'First Contract', 'Complete your first contract.', 'Congratulations! You fulfilled your first contract—here is to a hundred more!', { once: { silver: 10 } }, 'quests'),
    achDef('quest_5', 'Reliable Hands', 'Complete 5 contracts.', 'Five jobs done right. Word travels fast in small towns.', { privileges: { contractXpPct: 3 } }, 'quests'),
    achDef('quest_20', 'Veteran Contractors', 'Complete 20 contracts.', 'You have left a trail of people who know your name—and owe you a drink.', { atk: 1, luk: 1 }, 'quests'),
    achDef('rep_known', 'Familiar Faces', 'Reach Known standing in any settlement.', 'The innkeeper remembers your order before you sit down.', { luk: 1 }, 'reputation'),
    achDef('rep_respected', 'Well Regarded', 'Reach Well Respected standing in any settlement.', 'Doors open faster when locals trust your boots.', { privileges: { startingRepSteps: 1 } }, 'reputation'),
    achDef('rep_renowned', 'Local Legend', 'Reach Renowned standing in any settlement.', 'Your names are going to outlive the tavern roof.', { hp: 15, luk: 1 }, 'reputation'),

    // Gear & Economy
    achDef('proper_kit', 'Proper Kit', 'Equip your first Uncommon item.', 'Goodbye starter scraps, hello real metalwork.', { privileges: { finishes: ['reinforced', 'specialized'] } }, 'gear_rarity'),
    achDef('fine_workmanship', 'Fine Workmanship', 'Equip your first Rare item.', 'Blue-grade steel with the weight to prove it.', { privileges: { finishes: ['superior'] } }, 'gear_rarity'),
    achDef('relic_grade', 'Relic-Grade', 'Equip your first Epic item.', 'The kind of salvage that makes Immortals stare in the tavern.', { privileges: { commissionDiscountPct: 5 } }, 'gear_rarity'),
    achDef('full_kit_tansy', 'Dressed for Trouble', 'Equip gear in all 9 of Tansy’s slots.', 'Not a single bare slot left—pocketed, laced, and ready to stab.', { tansyHp: 10, luk: 1 }),
    achDef('full_kit_qtik', 'Decked Out', 'Equip gear in all 4 of Q’tik’s accessory slots.', 'Rings, cuffs, and amulet all humming in sync.', { qtikHp: 10 }),
    achDef('full_kit_crew', 'Fully Outfitted', 'Equip gear in every slot across both Tansy and Q’tik.', 'Thirteen slots filled. You finally look like proper adventurers.', { hp: 15, atk: 1, def: 1 }),
    achDef('all_uncommon_gear', 'Green Machine', 'Fill all 13 crew gear slots wearing Uncommon or better items.', 'Not a scrap of starter iron left anywhere on either of you.', { hp: 15, atk: 1, def: 1 }, 'gear_set'),
    achDef('all_rare_gear', 'True Blue', 'Fill all 13 crew gear slots wearing Rare or better items.', 'Thirteen slots of Rare-grade metalwork or better. Serious adventurer money.', { hp: 20, atk: 2, def: 1 }, 'gear_set'),
    achDef('all_epic_gear', 'Imperial Reliquary', 'Fill all 13 crew gear slots wearing Epic or better items.', 'Walking around wearing a small empire’s treasury from head to toe.', { hp: 30, atk: 3, def: 2, luk: 1 }, 'gear_set'),
    achDef('fresh_edge', 'Fresh Edge', 'Refit a Keystone Trinket with a stronger Aether Matrix.', 'A familiar enchantment, with considerably more bite.', { atk: 1, def: 1 }),
    achDef('refit_far_traveled', 'Far-Traveled Favorite', 'Refit a single item of equipment in 3 different regions.', 'The same trusted gear, reworked by three different forges, still unmistakably yours.', { privileges: { commissionDiscountPct: 5 } }),
    achDef('commission_three_towns', 'Patron of Three Forges', 'Commission equipment from Blacksmiths in 3 different settlements.', 'Three separate towns know your measurements, your business, and your silver.', { privileges: { commissionDiscountPct: 3 } }),
    achDef('high_roller', 'High Roller', 'Rent a Luxurious Room at an inn.', 'Clean sheets, hot water, and not a single squeaky floorboard.', { hp: 5 }),
    achDef('friends_high_places', 'Friends in High Places', 'Buy from a settlement shop or inn with a Reputation discount active.', 'Being known in town finally pays off right at the counter.', { privileges: { curioResalePct: 5 } }),
    achDef('field_medicine', 'Field Medicine', 'Use your first healing potion or tonic.', 'Turns out medicine works better when you actually drink it.', { once: { consumables: [{ id: 'basic_health_potion_z1', quantity: 1 }] } }),
    achDef('curio_broker', 'Curio Broker', 'Sell 5 salvaged curios.', 'One dead empire’s trash is your smoked-trout budget.', { luk: 1 }),
    achDef('bidding_frenzy', 'Bidding Frenzy', 'Trigger a Bidding War on the Aether-Net.', 'Nothing raises a price tag like two proud Immortals refusing to blink.', { privileges: { biddingWarPct: 5 } }),
    achDef('whale_bait', 'Whale Bait', 'Trigger a Whale Collector Buyout on the Aether-Net.', 'Somewhere out there, a rich Immortal just overpaid wildly.', { luk: 1 }),
    achDef('full_house', 'Full House', 'Settle 3 Aether-Net listings at once and sell all 3.', 'Three posted, three moved, clean sweep of the escrow board.', { privileges: { extraTradeListings: 1 } }),
    achDef('mob_silver_100', 'Coin From Carnage', 'Earn 100 cumulative silver from defeating mobs.', 'A hundred silver pried straight off hostile hides.', { atk: 1 }, 'mob_silver'),
    achDef('mob_silver_500', 'Blood Money', 'Earn 500 cumulative silver from defeating mobs.', 'Five hundred silver earned the loud, violent way.', { hp: 10 }, 'mob_silver'),
    achDef('mob_silver_1000', 'Monster Payroll', 'Earn 1,000 cumulative silver from defeating mobs.', 'A thousand silver in combat salvage. The wilderness is paying your rent.', { hp: 15, atk: 1 }, 'mob_silver'),
    achDef('shop_silver_100', 'Counter Regular', 'Earn 100 cumulative silver selling items at shops.', 'The local pawnbroker already has the scales ready when you walk in.', { luk: 1 }, 'shop_silver'),
    achDef('shop_silver_500', 'Pawn Baron', 'Earn 500 cumulative silver selling items at shops.', 'Five hundred silver across the counter without blinking.', { hp: 10 }, 'shop_silver'),
    achDef('shop_silver_1000', 'Liquidator', 'Earn 1,000 cumulative silver selling items at shops.', 'A thousand silver moved in local trade. Every merchant knows your pockets.', { hp: 10, luk: 1 }, 'shop_silver'),
    achDef('trade_silver_100', 'Aether-Net Debut', 'Earn 100 cumulative silver from the Aether-Net Trade-Stream.', 'First hundred silver off the market board. Welcome to the hustle.', { privileges: { curioResalePct: 5 } }, 'trade_silver'),
    achDef('trade_silver_500', 'Stream Hustler', 'Earn 500 cumulative silver from the Aether-Net Trade-Stream.', 'Five hundred silver from Immortals who hate farming their own gear.', { hp: 10 }, 'trade_silver'),
    achDef('trade_silver_1000', 'Market Shark', 'Earn 1,000 cumulative silver from the Aether-Net Trade-Stream.', 'A thousand silver off the Trade-Stream. Certified loot tycoons.', { hp: 10, luk: 2 }, 'trade_silver'),

    // Tansy's Shadow Deck
    achDef('shadow_first', 'First Thread', 'Bind your first Shadow imprint.', 'One fallen foe stitched neatly into Tansy’s shadow.', { tansyHp: 10 }, 'shadow_deck'),
    achDef('shadow_choir', 'Full Choir', 'Bind all 4 distinct Shadow roles in your deck.', 'Skirmisher, Mender, Hexer, Warder—every voice answering Tansy’s call.', { tansyHp: 10, atk: 1, def: 1 }, 'shadow_deck'),
    achDef('shadow_upgrade', 'Sharper Shade', 'Upgrade an already-bound Shadow imprint to a higher Tier.', 'Out with the old echo, in with something sharper.', { atk: 1 }),
    achDef('shadow_firing_squad', 'Firing Squad', 'Field 2+ Shadow-Skirmishers in active combat at the same time.', 'Why settle for one backline marksman when you can bring a volley?', { atk: 1 }),
    achDef('shadow_not_today', 'Not Today', 'Have a Shadow-Warder sacrifice itself to save Tansy from a lethal blow and win the fight.', 'The shade shattered in her place, and she stayed standing to finish the job.', { tansyHp: 10, def: 1 }),

    // Keystone Trinkets & Combat Synergies
    achDef('trinket_first', 'First Keystone', 'Equip your first Keystone Trinket.', 'A little Pre-Calamity engineering goes a long way when the dice turn sour.', { luk: 1 }, 'trinkets'),
    achDef('trinket_pair', 'Synchronized Pair', 'Equip a Keystone Trinket on both Tansy and Q’tik at the same time.', 'Necklace humming, amulet glowing—now you are fighting with both hands.', { hp: 5 }, 'trinkets'),
    achDef('trinket_reliquary', 'Full Reliquary', 'Equip all 4 distinct Keystone Trinkets over the campaign.', 'Every charm in the deck worn and field-tested. Nothing left on the shelf.', { privileges: { matrixResalePct: 5 } }, 'trinkets'),
    achDef('trinket_stop_hitting', 'Stop Hitting Yourself', 'Defeat an Elite or Boss with Q’tik’s Thorns Ward.', 'Why swing when the enemy is happy to finish themselves off?', { def: 1 }),
    achDef('trinket_no_dent', 'Not Even a Dent', 'Negate an incoming hit on Tansy to 0 damage with Umbral Ward.', 'One shadow-weasel took the hit for mom and dissolved in a puff of smoke without a scratch on Tansy.', { tansyHp: 5, luk: 1 }),
    achDef('trinket_flash_freeze', 'Flash Freeze', 'Use both Ice Patch charges from Permafrost Seal against a Zone Boss and win.', 'Just when they found their footing, the floor froze right back under them.', { qtikHp: 5 }),
    achDef('trinket_collateral', 'Magpie’s Hoard', 'Salvage 3 Aether Matrices through Magpie’s Fang.', 'The Shadow-Weasels have started sorting battlefield salvage by shine. Somewhere, an actual magpie is filing a copyright complaint.', { atk: 1 })
];

export const QUEST_ARCHETYPES = [
    {
        id: 'missing_person',
        label: 'Find & Escort',
        scenarios: [
            {
                variantId: 'lost',
                ranks: ['F', 'E', 'D'],
                pitch:
                    'Someone failed to return or is stranded nearby, and ' +
                    'a local party wants them found and brought back safely.',
                truth:
                    'The missing contact is stuck, turned around, or lying low ' +
                    'at a nearby spot and needs help getting back.',
                facts: {
                    sponsor: 'a local household, work crew, or outfit waiting on them',
                    person: 'a local worker, courier, or surveyor who missed their check-in',
                    place: 'a spot along their expected route fitting the local geography',
                    evidence: 'signs left along their route',
                    obstacle: 'a complication keeping them from getting back on their own',
                    stakes: 'their people are worried and something out there may find them first'
                }
            },
            {
                variantId: 'abducted',
                ranks: ['C', 'B'],
                pitch:
                    'Someone is pinned down or cut off inside a hostile site ' +
                    'overrun by non-human threats and cannot get out without a rescue.',
                truth:
                    'Rogue constructs, shades, or warped monsters hold the site ' +
                    'and have the missing person trapped inside until cleared.',
                facts: {
                    sponsor: 'the family, work crew, or locals left behind',
                    person: 'a local worker, surveyor, or traveler cut off inside the site',
                    place: 'an overrun local site or ruin holding the trapped person',
                    evidence: 'frightened signs of flight or a hasty distress mark near the approach',
                    obstacle: 'hostile non-human threats prowling the site and blocking the way out',
                    stakes: 'they cannot hold out inside for long while the site remains overrun'
                }
            }
        ],
        gates: []
    },
    {
        id: 'sealed_cache',
        label: 'Unclaimed Pre-Calamity Lead',
        scenarios: [
            {
                variantId: 'paymaster_strongbox',
                ranks: ['E', 'D', 'C', 'B'],
                pitch:
                    'An old Imperial tally points to an unclaimed Pre-Calamity ' +
                    'requisition cache or archive somewhere nearby.',
                truth:
                    'The claim is real and intact, though a local complication stands in the way.',
                facts: {
                    cache: 'an unclaimed Pre-Calamity requisition cache, archive, or reserve',
                    place: 'a tucked-away Imperial site or ruin fitting the region',
                    evidence: 'old Imperial tallies, survey marks, or local whispers pointing there',
                    obstacle: 'a local complication standing between the crew and claiming it',
                    stakes: 'intact Imperial goods are valuable, and other salvagers would gladly beat the crew to it'
                }
            },
            {
                variantId: 'cipher_compartment',
                ranks: ['E', 'D', 'C', 'B'],
                pitch:
                    'A surviving maintenance cipher points to an untouched ' +
                    'Imperial service depot or calibration station nearby.',
                truth:
                    'The station and its salvageable components are still intact, waiting to be claimed.',
                facts: {
                    cache: 'an untouched Pre-Calamity service reserve of spares, instruments, or records',
                    place: 'a standing Imperial installation fitting the region',
                    evidence: 'old alignment marks or cipher notes pointing to the site',
                    obstacle: 'a complication keeping the reserve out of easy reach',
                    stakes: 'working Imperial components fetch strong salvage value'
                }
            },
            {
                variantId: 'scout_dead_drop',
                ranks: ['E', 'D', 'C', 'B'],
                pitch:
                    'A salvaged trail-note marks an unclaimed dead-drop left ' +
                    'behind by an earlier surveyor or delver.',
                truth:
                    'The surveyor’s stash is still out in the area, unclaimed.',
                facts: {
                    cache: 'an earlier delver’s hidden samples, field notes, or salvage',
                    place: 'an out-of-the-way spot fitting the local terrain',
                    evidence: 'a marker or trail-note left by the previous delver',
                    obstacle: 'a complication standing between the crew and claiming the drop',
                    stakes: 'whatever the earlier delver left behind is still out there waiting'
                }
            }
        ]
    },

    {
        id: 'dormant_hazard',
        label: 'Dormant Imperial Hazard',
        scenarios: [
            {
                variantId: 'rogue_automaton',
                ranks: ['E', 'D', 'C', 'B'],
                pitch:
                    'An old maintenance log flags an active Pre-Calamity ' +
                    'defense unit still running its security loop nearby.',
                truth:
                    'The leyline-fed constructs never received a shutdown ' +
                    'order and attack anything entering their patrol zone.',
                facts: {
                    site: 'an overrun Imperial site or patrolled ground fitting the region',
                    threat: 'rogue Pre-Calamity constructs running a lethal standing order',
                    evidence: 'fresh scrape-marks and a faint arcane-copper hum locals avoid',
                    obstacle: 'active constructs guarding the sector',
                    stakes: 'the patrol zone keeps widening and threatens anyone passing near it'
                }
            },
            {
                variantId: 'breached_seal',
                ranks: ['E', 'D', 'C', 'B'],
                pitch:
                    'A damaged Imperial survey log points to a vault or complex ' +
                    'whose outer seal collapsed, letting hostile threats spill inside.',
                truth:
                    'Warped monsters, shades, or rogue constructs now hold the breached site.',
                facts: {
                    site: 'a breached vault or complex fitting the region',
                    threat: 'aether-warped horrors, shades, or constructs holding the breach',
                    evidence: 'signs of a broken seal and disturbed ground around the entrance',
                    obstacle: 'hostile non-human threats entrenched past the breach',
                    stakes: 'whatever moved inside is beginning to range further out'
                }
            },
            {
                variantId: 'leyline_anomaly',
                ranks: ['D', 'C', 'B'],
                pitch:
                    'An Imperial warning slate marks a leaking conduit node ' +
                    'that has warped or stirred up a dangerous local threat.',
                truth:
                    'Aether-warped horrors or haywire constructs have massed around the leaking conduit.',
                facts: {
                    site: 'a leaking Imperial conduit node hissing raw aether',
                    threat: 'conduit-warped monsters or constructs defending the leak',
                    evidence: 'warped growth, mineral scorch, and erratic aether static',
                    obstacle: 'hostiles entrenched around the leaking node',
                    stakes: 'the leak is warping everything downstream until the threat is cleared'
                }
            }
        ]
    },
    {
        id: 'local_bounty',
        label: 'Reclaim / Clear Site',
        scenarios: [
            {
                ranks: ['F', 'E', 'D', 'C', 'B'],
                pitch:
                    'A local site has been overrun by clearly hostile non-human threats ' +
                    'and needs to be cleared out so the area is safe again.',
                truth:
                    'Rogue constructs, shades, or warped monsters hold the site in force.',
                facts: {
                    sponsor: 'locals, a work crew, or travelers shut out by the threat',
                    site: 'a local place, worksite, outpost, or ground overrun by the threat',
                    threat: 'hostile non-human threats (constructs, shades, undead, or warped monsters)',
                    evidence: 'abandoned tools, damage, or clear signs of the occupation',
                    obstacle: 'the hostile non-human force holding the site',
                    stakes: 'the ground stays unusable and dangerous until the site is cleared'
                }
            }
        ]
    },
    {
        id: 'field_job',
        label: 'Field Job',
        scenarios: [
            {
                ranks: ['F', 'E', 'D', 'C', 'B'],
                pitch:
                    'A local contact needs a specific hands-on task, ' +
                    'inspection, repair, or delicate errand handled nearby.',
                truth:
                    'The objective can be completed on site once its ' +
                    'complication is resolved.',
                facts: {
                    sponsor: 'a local guild, household, or crew that cannot spare the hands',
                    task: 'a specific hands-on errand fitting the region’s trades or tensions',
                    place: 'a local work site or spot fitting the region',
                    evidence: 'notes, markers, or an unfinished job waiting on site',
                    obstacle: 'a practical, social, or environmental snag at the site',
                    stakes: 'the problem blocks the sponsor’s next step until sorted out'
                }
            }
        ]
    },
    {
        id: 'courier_recovery',
        label: 'Recovery & Handover',
        scenarios: [
            {
                ranks: ['F', 'E', 'D', 'C', 'B'],
                pitch:
                    'Something of value is missing, stranded, or held ' +
                    'elsewhere, and a local party wants it recovered and brought back.',
                truth:
                    'The target item is waiting at the recovery site and ' +
                    'must be brought back to the sponsor.',
                facts: {
                    sponsor: 'the merchant, guild, or household waiting on the item',
                    item: 'a missing consignment, record, tool, or commissioned piece',
                    place: 'the stretch or spot where the trail leads',
                    evidence: 'a missed check-in, torn note, or trail sign',
                    obstacle: 'whatever complication is keeping the item out of reach',
                    stakes: 'someone is counting on the item being returned intact'
                }
            }
        ]
    }
];

/*
 * Creative lenses for non-combat quests. Broad angles only — never scripts.
 * The GM draws concrete details from the region's spine, cast, and terrain.
 */
export const QUEST_PROBLEM_LENSES = [
    {
        id: 'social_leverage',
        label: 'Competing Interests / Prior Claim',
        guidance:
            'Another person or group has an established interest in the objective or its circumstances. Give them a concrete reason for their position, something they actually want, and something they would be reluctant to surrender. Their interests need not be malicious or unreasonable. Preserve their agency: courtesy, a plausible explanation, or the crew claiming a System quest does not automatically settle a disagreement. Let negotiation, evidence, compromise, compensation, an alternative arrangement, or a convincing change in circumstances matter. Do not manufacture an additional obstacle once a satisfactory resolution has been reached. Never invent a mechanical payment or reward.'
    },
    {
        id: 'stealth_timing',
        label: 'Patrolled / Watched Ground',
        guidance:
            'A live patrol, lookout, or territorial threat controls the approach. Slipping past on timing, drawing their attention away, or using cover can get the crew in and out cleanly. If the crew chooses to fight, request a real encounter inside <plan> using <AETHERMOOR:REQUEST_ENCOUNTER type="normal_pack" /> for a group or <AETHERMOOR:REQUEST_ENCOUNTER type="elite" /> for one significant opponent. Do not narrate a free kill.'

    },
    {
        id: 'field_deduction',
        label: 'Contradictory Trail / Investigation',
        guidance:
            'Something at the site does not add up — staged tracks, a decoy drop, tampered tallies, or conflicting accounts from witnesses. Inspecting clues, questioning details, and connecting the contradiction leads straight to the true objective.'
    },
    {
        id: 'imperial_mechanism',
        label: 'Live Imperial Protocol',
        guidance:
            'A functioning Pre-Calamity terminal, ward-gate, or custodian routine is still enforcing an old Imperial procedure (authentication, relay routing, tally verification, or containment reset). Reading its signage or logs and satisfying or spoofing its logic grants access.'
    },
    {
        id: 'environmental_hazard',
        label: 'Volatile Site Condition',
        guidance:
            'The site itself is unstable or hazardous — a flooding culvert, venting aether line, bitter current, volatile spores, or fragile terrain — so rushing in blindly ruins the prize or cuts off the exit. Careful staging, timing, or preparation resolves it safely.'
    },
    {
        id: 'dirty_twist',
        label: 'Incomplete Story / Conflicting Interests',
        guidance:
            'The original account is incomplete, biased, or missing an important perspective. Establish another affected person or group with understandable interests of their own. The appealing solution for one party may inconvenience another. This need not imply a conspiracy, villain, or betrayal. Make the circumstances discoverable through ordinary interaction and allow the crew to decide whether and how to help. Respect established ownership, motives, and consequences rather than having everyone immediately defer to the protagonists. Preserve the engine-authored target and completion conditions. Do not declare completion if the crew chooses to walk away.'
    }
];

export const QUEST_ARCHETYPES_BY_CHANNEL = {
    social: new Set([
        'local_bounty',
        'field_job',
        'courier_recovery',
        'missing_person'
    ]),
    overland: new Set([
        'local_bounty',
        'field_job',
        'courier_recovery',
        'missing_person',
        'sealed_cache',
        'dormant_hazard'
    ]),
    instance: new Set([
        'sealed_cache',
        'dormant_hazard'
    ])
};

export const INSTANCE_ARCHETYPES = {
    pre_calamity_ruin: {
        id: 'pre_calamity_ruin',
        label: 'Pre-Calamity Ruin / Vault',
        ecology: 'Rogue Pre-Calamity constructs, defense golems, aether-shades, or conduit-warped monstrosities.',
        roomRoles: {
            entrance: 'breached Imperial threshold or airlock',
            chamber: 'guarded conduit gallery or security bay',
            inner_chamber: 'core chamber or central control hall',
            vault_chamber: 'sealed Imperial vault or paymaster strongroom'
        }
    },
    overrun_worksite: {
        id: 'overrun_worksite',
        label: 'Overrun Worksite / Manufactory',
        ecology: 'Haywire labor constructs, malfunctioning Imperial machinery, or blight-mutated horrors that drove the workers out.',
        roomRoles: {
            entrance: 'evacuated loading yard, quarry mouth, or gatehouse',
            chamber: 'overrun workshop floor, foundry bay, or rail shed',
            inner_chamber: 'central turbine room, crane hall, or pit heart',
            vault_chamber: 'locked tool-crib, foreman’s strongroom, or salvage locker'
        }
    },
    abandoned_hamlet: {
        id: 'abandoned_hamlet',
        label: 'Evacuated / Haunted Settlement',
        ecology: 'Aether-shades, restless undead, hollow armor, or warped monsters prowling the empty buildings.',
        roomRoles: {
            entrance: 'empty village gate, overgrown lane, or quiet square',
            chamber: 'overrun common hall, ruined courtyard, or boarded street',
            inner_chamber: 'belltower, old manor hall, or heart of the haunt',
            vault_chamber: 'sealed root cellar, parish strongroom, or buried cache'
        }
    },
    corrupted_hollow: {
        id: 'corrupted_hollow',
        label: 'Blight-Warped Hollow / Monster Den',
        ecology: 'Clearly hostile mana-warped monsters, mutated hive-creatures, or living aether anomalies (never ordinary wildlife or animals with young).',
        roomRoles: {
            entrance: 'blighted trailhead, cracked cavern mouth, or warped thicket',
            chamber: 'contested hollow, sunken gallery, or crystal-choked run',
            inner_chamber: 'deepest cavern, hive heart, or anomaly core',
            vault_chamber: 'sunken salvage pocket, drowned alcove, or old delver stash'
        }
    },
    overrun_outpost: {
        id: 'overrun_outpost',
        label: 'Overrun Watchpost / Waystation',
        ecology: 'Awakened sentry constructs, spectral garrison echoes, or warped monsters that overran an abandoned post.',
        roomRoles: {
            entrance: 'broken perimeter gate or silent watchyard',
            chamber: 'barrack wing, rampart walkway, or ruined supply court',
            inner_chamber: 'command keep, signal tower, or inner bastion',
            vault_chamber: 'sealed armory locker or quartermaster’s strongroom'
        }
    },
    sealed_reliquary: {
        id: 'sealed_reliquary',
        label: 'Breached Conduit / Sealed Sanctum',
        ecology: 'Bound stone or brass golems, ward-shades, undead custodians, or aether-fed constructs enforcing dead protocols.',
        roomRoles: {
            entrance: 'cracked ward-gate or sunken portico',
            chamber: 'pillared nave, relay corridor, or warded cloister',
            inner_chamber: 'inner sanctum, conduit altar, or warden’s hall',
            vault_chamber: 'reliquary alcove, sealed offertory, or side treasury'
        }
    }
};

export const ZONE_SPINE_AXES = {
    faction_friction: {
        id: 'faction_friction',
        label: 'Faction / Town Friction',
        guidance:
            'Two or more local factions, guilds, syndicates, or settlement authorities are clashing over territory, trade, or leverage.',
        forcesPrompt: '2–3 competing local factions or authorities'
    },
    hardware_crisis: {
        id: 'hardware_crisis',
        label: 'Pre-Calamity Hardware Crisis',
        guidance:
            'Failing or unstable Imperial infrastructure (a cracked reactor, rogue weather-spire, stuck transit lock, or runaway defense grid) is threatening the region while locals or salvagers scramble to contain, exploit, or shut it down.',
        forcesPrompt: '1–3 involved forces (e.g., the failing Imperial system plus any salvage crew, wardens, or locals reacting to it)'
    },
    regional_ecology: {
        id: 'regional_ecology',
        label: 'Regional Ecology / Monster-Folk Pressure',
        guidance:
            'A non-humanoid or monster-folk pressure (apex migration, aggressive monster-folk war-band, mana-blight terror, or awakened regional menace) is reshaping the territory and squeezing routes or settlements.',
        forcesPrompt: '1–3 involved forces (e.g., the dominant monster/monster-folk group plus any local hunters, settlers, or rival packs)'
    }
};

export const ZONE_SPINE_LOCI = {
    wilds_autonomous: {
        id: 'wilds_autonomous',
        label: 'Wilds & Outlands (Unrelated to Town)',
        guidance:
            'The conflict takes place entirely out in the wilds, ruins, or borderlands. The local settlement is just a normal trade stop and safe harbor—do NOT tie the crisis to town governance, taxes, or local merchants.'
    },
    infrastructure_core: {
        id: 'infrastructure_core',
        label: 'Pre-Calamity System / Site',
        guidance:
            'Centered on a major Pre-Calamity installation, transit network, conduit grid, or sealed complex whose failure, activation, or breach threatens the region.'
    },
    frontier_converging: {
        id: 'frontier_converging',
        label: 'External Surge / Outsider Friction',
        guidance:
            'Driven by outside arrivals—rival Immortal expeditions, invading monster forces, or cross-border war-bands—disrupting the region from beyond its normal routine.'
    },
    settlement_civic: {
        id: 'settlement_civic',
        label: 'Settlement-Centered',
        guidance:
            'Anchored directly around the local settlement’s survival, defenses, trade lifelines, or competing local powers.'
    }
};

export const ZONE_SPINE_POPULACES = {
    nonhuman_settlement: {
        id: 'nonhuman_settlement',
        label: 'Non-Human Aethermoor Settlement',
        guidance:
            'The region’s settlement and residents are predominantly a non-human Aethermoor people suited to the geography (e.g., scaled riverfolk, subterranean carapace-kin, cliff-dwelling winged folk, amphibious deep-dwellers, or beastkin) rather than humans.'
    },
    monsterfolk_clans: {
        id: 'monsterfolk_clans',
        label: 'Monster-Folk War-Clans / Outland Territories',
        guidance:
            'Sapient monster-folk factions or armed war-bands hold territory outside the settlement with their own rivalries and ambitions. Keep hostile actors strictly to armed fighters and war-parties—never civilian villages or families.'
    },
    mixed_frontier: {
        id: 'mixed_frontier',
        label: 'Mixed Frontier & Reckless Immortals',
        guidance:
            'A lively mix of Aethermoor species, frontier locals, and loud or overconfident Immortal crews/guilds meddling in regional sites.'
    },
    imperial_remnants: {
        id: 'imperial_remnants',
        label: 'Imperial Automata, Wards & Legacy Custodians',
        guidance:
            'Still-active Pre-Calamity constructs, automated wards, or eccentric legacy custodian orders still enforcing old Imperial protocols across the territory.'
    },
    human_frontier: {
        id: 'human_frontier',
        label: 'Grounded Settlers & Frontier Trades',
        guidance:
            'Ordinary frontier settlers, surveyors, craft guilds, and caravan outfits making a living around the region’s Imperial bones.'
    }
};

export const ZONE_SPINE_DRIVERS = {
    rogue_hardware: {
        id: 'rogue_hardware',
        label: 'Runaway / Malfunctioning Imperial Hardware',
        guidance:
            'A Pre-Calamity reactor, defense grid, weather-spire, or warden system is destabilizing or running a lethal purge loop—impersonal, dangerous, and impossible to negotiate with.'
    },
    blight_apex: {
        id: 'blight_apex',
        label: 'Mutated / Blight-Maddened Monster Menace',
        guidance:
            'An aether-warped terror, mana-blight apex, or corrupted monster swarm is rampaging or spreading corruption—unambiguously hostile and destructive (never an ordinary animal or protective nesting mother).'
    },
    aetheric_haunt: {
        id: 'aetheric_haunt',
        label: 'Restless Aetheric Haunt / Revenant Surge',
        guidance:
            'A cracked seal, disturbed Imperial burial, or leyline fracture is spilling aggressive aether-shades, hollow armor, and undead across the region, anchored by a dominant spectral or undead horror.'
    },
    awakened_guardian: {
        id: 'awakened_guardian',
        label: 'Unsealed Vault Threat / Rogue Warden or Chimera',
        guidance:
            'An Imperial security warden, war-construct, bound chimera, or hostile revenant broke loose from a breached vault or tripped seal and attacks anything in its expanding perimeter.'
    },
    construct_network: {
        id: 'construct_network',
        label: 'Expanding Construct Network / Haywire Protocol',
        guidance:
            'A still-active Pre-Calamity manufactory, quarry grid, or survey network is fielding waves of rogue automata and golems to reclaim surrounding ground under a broken Imperial directive.'
    }
};

export const ZONE_SPINE_APPROACHES = {
    indirect_countermeasure: {
        id: 'indirect_countermeasure',
        label: 'Indirect Preparation / Countermeasure Hunt',
        guidance:
            'The climax threat cannot simply be rushed head-on (shielded, sealed, runaway core, or overwhelming edge). Early chapters recover specific countermeasures—Imperial shutdown manuals, dampening rods, bypass keys, or disabling outer relays—so the climactic showdown becomes winnable.'
    },
    weaken_network: {
        id: 'weaken_network',
        label: 'Dismantle Outer Anchors',
        guidance:
            'Early chapters knock out the threat’s outer supports—relay pylons, forward camps, supply caches, or lieutenant strongholds—stripping its backing or forcing the boss into the open.'
    },
    race_for_leverage: {
        id: 'race_for_leverage',
        label: 'Expedition / Race for Access',
        guidance:
            'Escalating instability or hostile rivals create urgency around a sealed regional prize or core site; early chapters track routes, recover access keys/intel, or cut off rival teams before the climactic breach.'
    },
    trail_of_escalation: {
        id: 'trail_of_escalation',
        label: 'Escalating Trail of Incidents',
        guidance:
            'Outlying disruptions (wrecked waystations, strange anomalies, stranded scouts, or skirmishes) gradually trace inward to the true source, culminating in a decisive confrontation at its heart.'
    }
};

/*
 * Zone dungeon clue registers. These are FLAVOR ANGLES, not scripts:
 * each names the register of evidence and where it points, while the
 * concrete details (the landmark, the witness, the exact sign) come
 * from the GM using the region's spine, factions, terrain, and local
 * cast. Two zones may share a register and still read as different
 * clues because the specifics are never authored here.
 */
export const DUNGEON_CLUE_TEMPLATES = [
    {
        id: 'witness_sighting',
        register: 'sighting',
        guidance:
            'Someone claims to have seen or heard something odd out that way — lights, sounds, movement, smoke — and is uneasy or curious about it.'
    },
    {
        id: 'old_record',
        register: 'record',
        guidance:
            'A fragment of record — survey note, ledger, map margin, tavern ledger, old claim — disagrees with what is actually out there, implying something unlisted.'
    },
    {
        id: 'environmental_wrongness',
        register: 'sign',
        guidance:
            'The land or wildlife itself is subtly wrong in that direction — animals avoiding it, vegetation stunted or thriving wrongly, a hum or draft that should not be there.'
    },
    {
        id: 'local_knowledge',
        register: 'lore',
        guidance:
            'A local knows something from lived experience — an old story, a grandparent\'s warning, a closed-off family memory — that points out that way.'
    },
    {
        id: 'traffic_evidence',
        register: 'traffic',
        guidance:
            'Evidence that people or things have been quietly moving to or from that area — tracks, missing supplies, someone who goes out that way and will not say why.'
    }
];

/*
 * Chronicles, enduring continuity, on-demand recall, and cast anchor limits.
 * Pure configuration data — no runtime state or RNG.
 */
export const CHRONICLE_CONFIG = {
    version: 1,
    reviewCadenceSlots: 32,
    softMaxEnduringTraits: 12,
    hardMaxEnduringTraits: 16,
    maxBeatsPerRegion: 30,
    maxBeatTextLength: 320,
    maxTraitTextLength: 220,
    maxTagCount: 5,
    maxTagLength: 32,
    maxLookLength: 120,
    maxCastBlurbLength: 350,
    maxRecallItems: 3,
    maxRecallChars: 1400,
    recallCooldownSlots: 6,

    merchantRoleKeywords: {
        blacksmith: [
            'blacksmith', 'smith', 'armorer', 'armourer',
            'forger', 'forge', 'artificer', 'metalsmith'
        ],
        herbalist: [
            'herbalist', 'apothecary', 'alchemist',
            'healer', 'chemist', 'brewer'
        ],
        innkeeper: [
            'innkeeper', 'tavernkeeper', 'barkeep', 'bartender',
            'publican', 'host', 'hostess', 'landlord', 'landlady', 'inn'
        ],
        curio_buyer: [
            'pawnbroker', 'pawn', 'broker', 'collector',
            'antiquarian', 'curio', 'scrap', 'fence', 'appraiser', 'dealer'
        ]
    },

    /*
     * Excluded from single-word recall triggers so ordinary prose
     * ("down into the valley", "check the forge") never wakes up an
     * archived region by accident. Full multi-word proper names still match.
     */
    recallStopwords: new Set([
        'the', 'and', 'for', 'that', 'this', 'with', 'from', 'they', 'them',
        'their', 'there', 'here', 'where', 'when', 'what', 'which', 'who',
        'whom', 'whose', 'why', 'how', 'have', 'has', 'had', 'been', 'being',
        'were', 'was', 'are', 'not', 'but', 'can', 'could', 'would', 'should',
        'will', 'shall', 'may', 'might', 'must', 'just', 'only', 'also',
        'very', 'more', 'most', 'some', 'any', 'all', 'both', 'each', 'few',
        'many', 'much', 'other', 'another', 'such', 'than', 'then', 'now',
        'still', 'back', 'out', 'into', 'onto', 'over', 'under', 'about',
        'after', 'before', 'between', 'through', 'during', 'without',
        'within', 'along', 'around', 'down', 'off', 'above', 'below', 'near',
        'far', 'away', 'again', 'once', 'ever', 'never', 'always', 'often',
        'sometimes', 'well', 'good', 'bad', 'big', 'small', 'little', 'long',
        'short', 'right', 'left', 'first', 'last', 'next', 'same', 'own',
        'like', 'want', 'need', 'know', 'think', 'feel', 'look', 'see', 'saw',
        'seen', 'hear', 'heard', 'say', 'said', 'tell', 'told', 'ask', 'asked',
        'talk', 'spoke', 'get', 'got', 'give', 'gave', 'take', 'took', 'make',
        'made', 'come', 'came', 'going', 'went', 'gone', 'find', 'found',
        'keep', 'kept', 'let', 'put', 'set', 'try', 'tried', 'use', 'used',
        'work', 'call', 'called', 'move', 'moved', 'head', 'headed', 'walk',
        'walked', 'turn', 'turned', 'check', 'checked', 'wait', 'stay',
        'leave', 'open', 'close', 'start', 'stop', 'hold', 'pull', 'push',
        'grab', 'drop', 'buy', 'sell', 'pay', 'paid', 'spend', 'spent', 'eat',
        'drink', 'sleep', 'rest', 'wake', 'fight', 'hit', 'kill', 'run', 'ran',
        'she', 'her', 'hers', 'him', 'his', 'its', 'our', 'ours', 'you',
        'your', 'yours', 'myself', 'herself', 'himself', 'ourselves',
        'something', 'anything', 'nothing', 'everything', 'someone', 'anyone',
        'everyone', 'nobody', 'somewhere', 'anywhere', 'everywhere', 'nowhere',
        'time', 'day', 'days', 'night', 'morning', 'evening', 'hour', 'hours',
        'minute', 'minutes', 'moment', 'today', 'tomorrow', 'yesterday',
        'later', 'soon', 'already', 'yet', 'maybe', 'perhaps', 'really',
        'actually', 'probably', 'sure', 'okay', 'yeah', 'yes', 'nope', 'hey',
        'hmm', 'please', 'thanks', 'thank', 'sorry', 'kind', 'sort', 'bit',
        'way', 'thing', 'things', 'stuff', 'part', 'side', 'end', 'point',
        'case', 'fact', 'idea', 'plan', 'deal', 'job', 'hand', 'hands',
        'eyes', 'face', 'voice', 'door', 'room', 'table', 'chair', 'bed',
        'floor', 'wall', 'roof', 'window', 'street', 'pack', 'bag', 'gear',
        'item', 'items', 'coin', 'coins', 'food', 'meal', 'supper',
        'breakfast', 'dinner', 'potion', 'potions', 'tonic', 'tonics',
        'matrix', 'matrices', 'curio', 'curios', 'trinket', 'trinkets',
        'ring', 'rings', 'amulet', 'boots', 'gloves', 'chest', 'weapon',
        'armor', 'loot', 'level', 'valley', 'river', 'forest', 'woodland',
        'woods', 'hills', 'hill', 'mountain', 'mountains', 'marsh', 'swamp',
        'coast', 'coastal', 'ocean', 'island', 'islands', 'desert',
        'badlands', 'jungle', 'ashlands', 'wastes', 'ruins', 'ruin', 'tundra',
        'caverns', 'cavern', 'deep', 'high', 'old', 'new', 'north', 'south',
        'east', 'west', 'town', 'village', 'city', 'settlement', 'outpost',
        'frontier', 'forge', 'foundry', 'tavern', 'inn', 'shop', 'store',
        'market', 'bazaar', 'bridge', 'gate', 'road', 'path', 'trail', 'camp',
        'keep', 'tower', 'spire', 'vault', 'temple', 'shrine', 'hall', 'house',
        'lodge', 'harbor', 'port', 'bay', 'cove', 'pass', 'ridge', 'basin',
        'hollow', 'glade', 'meadow', 'field', 'plain', 'plains', 'lake',
        'pond', 'spring', 'creek', 'falls', 'cliff', 'peak', 'peaks', 'stone',
        'rock', 'iron', 'steel', 'brass', 'copper', 'gold', 'silver', 'glass',
        'bone', 'ash', 'ashen', 'black', 'white', 'red', 'blue', 'green',
        'gray', 'grey', 'dark', 'bright', 'dead', 'broken', 'sunken', 'fallen',
        'sky', 'aether', 'imperial', 'empire', 'calamity', 'pre', 'post',
        'uncharted', 'region', 'zone', 'local', 'site', 'place', 'area',
        'ground', 'stretch', 'border', 'crossing', 'lands', 'land', 'country',
        'water', 'waters', 'sea', 'shore', 'shores', 'caldera', 'citadel',
        'enclave', 'arcology', 'aqueduct', 'junction', 'conservatory',
        'observatory', 'shipyard', 'megalopolis', 'grounds', 'sect', 'guild',
        'clan', 'folk', 'people', 'crew', 'quest', 'contract', 'system',
        'immortal', 'immortals', 'tansy', 'qtik', 'tik', 'weasel', 'weasels',
        'shadow', 'shadows'
    ])
};

// This is the end of data.js

