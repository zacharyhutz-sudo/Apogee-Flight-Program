# Apogee Flight Program

## The destination

A player who once struggled to finance a launch should one day look back at Earth from a self-sustaining, green Mars. Flying is the way players discover and connect worlds. Settlements give those journeys a purpose. The long game is to establish civilizations capable of exploring beyond their home star.

## Player experience

1. Design, test and fly a vehicle. Make failure informative with telemetry, flight recordings and free practice.
2. Survey a destination. Discover its gravity, atmosphere, deposits and environmental constraints before committing resources.
3. Supply a robotic foothold. Send equipment, establish power, process local materials and run science missions.
4. Establish a permanent settlement. Bring crews, provide shelter and life support, build redundancy and reduce dependence on imported supplies.
5. Transform suitable worlds over generations. Track pressure, atmospheric composition, heat, radiation, water, soil, biomass and habitability. Each intervention should have prerequisites, visible consequences and tradeoffs. Some worlds will always need protected habitats.
6. Use the new civilization as an independent departure point. Return to earlier worlds and see how they have changed.

## Design rules

- Keep manual flight grounded in the simulator. Show what a route costs, how it is navigated, what can fail and which actions are automated. Label compressed logistics time separately from orbital predictions.
- Give each world distinct constraints. Lunar vacuum favors sealed habitats and fuel export. A thin Martian atmosphere changes entry and heat retention. Distant icy moons need alternative power sources.
- Preserve local inventories. Cargo has an origin, transit state and destination. Never spend the same unit twice. Automation must have visible limits, costs and a recovery path. A fuel shortage should create a resupply objective.
- Keep each milestone useful. A settlement should unlock new decisions, routes or capabilities. Avoid making each planet a recolored copy with larger numbers.
- Maintain the isometric pixel-art style, readable silhouettes and restrained instrument colors. Show physical progress through machinery, lights, traffic, atmosphere and ground cover. Keep touch controls usable in both orientations and respect reduced motion.
- Preserve old saves and existing mission access. Avoid resetting progress to introduce a new system.

## Architecture and roadmap

**Earth and Moon · Phases 1–11.** Earth hosts the launch economy, VAB and pilot roster. The Moon proves local extraction, construction, power distribution and crew specialization. Preserve their existing storage and rules.

**Transport · Phase 12, first release.** A persistent logistics fleet operates alongside one manually piloted flight. Tankers supply a lunar-orbit depot. Automated carriers dock, take fuel, survey Mars and deliver prepaid cargo. Build an uncrewed research station from local inventory. Routes use compressed game timers and deterministic events, including offline catch-up. This does not simulate heliocentric trajectories or manual docking.

**Transport · current scope.** Earth-orbit operations include maneuver planning, rendezvous, docking, propellant transfer and parked ships. Pathfinder offers a manual transfer and descent. Automated carriers retain their saved cargo and timers.

**Mars · Phase 13, Pathfinder.** Building the survey station unlocks a dedicated lander. The player picks a compressed transfer window or an express departure, sets atmospheric entry angle and commands engine ignition. Flight checkpoints support free retries from entry. The model uses a fixed entry angle, exponential density, a heat index, chute braking and vertical powered descent. It does not model a free-flight heliocentric trajectory.

Utopia Planitia has a fixed landing site with a rover, solar field, ice drill and sealed habitat. Local construction stores are separate from freight reserved for the robotic station. Dust interrupts the drill while the habitat has priority. Four settlers arrive by automated transfer and increase science output. The next surface expansion can add site selection, placement, crew assignments and food production. Preserve the settlement and its reserves through that transition.

**Terraforming · Phase 14, Utopia.** Five timed projects restore one basin. Pressure and warming precede meltwater, fertile soil and forest cover. Players trade local supplies for speed while preserving the crew water reserve. Research increases when the forest matures, including partial intervals during offline catch-up. Both the surface illustration and orbital chart change. The climate model uses scripted, bounded targets on a compressed clock. Settlers still need sealed habitats. Future work can add atmospheric composition, independent ecosystem dynamics and multiple sites.

**Outer system · Phase 15.** Utopia builds Argo after the forest matures. The player decides how much metal and ice to gather before permanently moving the ship to Callisto. Rovers support construction even after a minimum cargo transfer. The player chooses which industry to develop first. A garden habitat supports six settlers and unlocks research shipments and fuel exports to lunar orbit. The model abstracts food and air recycling. Argo uses compressed automated routes and shares depot reservations with Atlas.

**Interstellar · Phase 16.** An independent Callisto can build the first orbital shipyard. Five fictional systems have fixed star positions. The first yard creates a persistent seed that determines the climates, gravity and deposits of three worlds per system. Keep the chart generator and numeric IDs stable across versions. Migrate existing charts before changing their interpretation.

Generation ships use one assembly slot per yard. Departures free the slot and travel independently on a compressed clock. Display generations as a narrative measure of travel time. Landing kits bias early development toward industry or water reserves. A new colony can invest in local conditions or build an orbital yard to launch from its own stockpile. Local transfers between sibling worlds take 45 seconds after assembly.

Frost, desert, prairie and ocean colonies have distinct two-stage restoration paths. Basalt settlements build sealed underground cities while their surfaces remain airless. Each completed project alters local yields and research. Production starts on arrival and rates change at completion, including during offline catch-up. The network collects whole research points from each colony, retaining fractions locally.

**Civilization · Phase 17.** Extrasolar worlds share a two-minute growing season. Ecology and planetary projects affect yields, and agricultural investment trades local construction supplies for food security and housing. Choices are reversible. A shortage suspends growth and bonuses without killing residents. Core production continues to let struggling settlements recover. Keep Earth, Moon, Mars and Callisto on their existing economies.

At each boundary, finish production and arrivals, harvest, reserve outgoing shipments, credit deliveries, feed residents, then update stability and growth. Exchange is simultaneous on the seasonal clock. Routes are standing orders with no separate freighter simulation. A delivery cannot be forwarded during the same exchange. Fractional season progress and route totals persist across saves.

## Galaxy exploration · Phase 18

Players choose which signals deserve a probe, which surveyed planets merit a generation ship and which colonies should become launch sites. A persistent seed places 55 new stars beyond the five original systems. Twelve sectors each contain five systems with three different climates per system. Worlds 0–14 retain their earlier properties. The atlas stores surveyed system IDs, up to two pending probes and up to three pinned planets. Older saves acquire the atlas on their first survey or pin.

Uncharted stars reveal only broad orbital clues. A completed survey unlocks all three worlds together. Geological traits change resource yields, engineering cost, construction time or mature research output. Compare baseline production at landing with production after both projects. Keep the cost of the generation ship separate. Distant shipyards can shorten later journeys. Every world can sustain a settlement, but only four of the five climate types support open-air restoration.

The sector and galaxy maps show local and cross-sector connections respectively. Surface views share a generated terrain profile across three adjacent locations. Climate, project stage, population and farms affect the scene. Active biospheres use seasonal weather and water levels. Reduced motion disables the animated clouds, precipitation, beacons and rover.

## Living worlds · Phase 19

Extend the choice of destination beyond mineral yields. Each surveyed non-basalt world has a seeded ecological baseline that improves with its two planetary projects. Compare the post-project score and suggested extra budget separately from ship and project costs. The recommendation assumes Balanced focus through the dry season. Players can rely on renewable ice or change focus to save construction costs.

A colony starts its optional ecosystem simulation with the first installation after both projects. Preserve existing saves, core production and colony stock until the player invests. The surface of a basalt colony stays airless. The simulation uses simplified game indices and gas fractions, with an inert remainder.

At each shared season boundary, finish local production, update water, withdraw opted-in irrigation from ice above the reserve, then update fertility, atmosphere, wildlife and the healthy-season streak before harvest and trade. The new research rate applies to subsequent time. Active play, offline catch-up and the next-harvest preview use the same environmental transitions. Recovery restores bonuses without replacing equipment. Keep the four seasonal phases, installation choices, last irrigation use and streak in the save.

## From launch to settlement · Phases 20–25

A sponsored sounding, second foundry and orbital flight teach the player to pay for a launch, collect production and fund upgrades. Milo follows ten chapters from that first flight to a sustained biosphere. The station, orbital rescue, crew, manual Pathfinder landing and six rover sectors provide side missions. Standard guidance remains available for players who prefer the settlement game.

## Release candidate · Phase 26

**First session.** The objective is a self-directed loop. Choose a contract, understand the cost, launch, get paid, reinvest at the range and see a specific reason to fly again. The height bar measures actual progress on the 15 km flight. Preflight presents the sponsored option alongside the player's design. The debrief points to a next action. The first collection prompt also offers a direct button.

**Economy.** Protect first payouts. Forecast a repeat using the current rocket, paid propellant, available storage and any eligible relief. A successful repeat of the Hop, Recovery or Orbit earns a surplus with its recommended rocket when storage permits. Reimburse up to half the fuel, capped at 220 units. Keep the payout independent of dry mass so adding unnecessary hardware cannot increase it.

**Presentation.** On touch devices the island targets at most 30 frames per second and stops drawing under a modal panel. Production and the flight clock run independently. Reduced motion removes camera easing and optional animations. The mixer follows engine state, pauses with page visibility and keeps audio settings on this device.

**Endgame.** Twelve medals form one constellation. The player can work toward the goals in any order, alongside or after the ten chapters. Derive progress from settled contracts, installed modules, rescue status, unloaded samples and established colonies. Record the first qualifying harvest streak per planet during both live and offline simulation. The finale remembers the player's first living world, pays once and leaves the save open for exploration.

## Engineering checks

Keep world IDs stable across saves. Separate simulation from presentation. Use the same state transitions for active and offline time. Test interrupted flights, cargo conservation, competing vessels, full stores, invalid saves and repeat visits. Verify the default experience on desktop, portrait and landscape before publishing.
