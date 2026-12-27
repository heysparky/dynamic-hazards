# Dynamic Hazards

A Foundry VTT v14 module for D&D 5.5e. Fires take their own turn in initiative, spread square by square and can be fought like any monster, so the GM does not have to track them by hand.

In development. So far a fire can burn, spread and be fought. Fuel, burning creatures and ability checks against the fire are not built yet.

## Using a fire

These are for the GM, on a map with a grid.

1. In the token controls, click **Light a Fire** and place a burning square. The first time, this creates a Fire actor. If an encounter is open, the fire joins it with one entry for the whole fire, however many squares burn. Otherwise, add any burning square to combat the usual way.
2. On the fire's turn, each square loses HP and rolls to spread. If it spreads, the squares about to catch fire show in orange on the map. Click squares to add or remove them, then press **Spread** or **No Spread**.
3. Attack burning squares like any monster. At 0 HP a square goes out and its token disappears. Quarter, half and no damage are worked out for you when you apply damage.

Squares that have burned do not catch fire again unless you add them yourself. **Clear Burned Squares** in the token controls forgets them for the whole map.

To change how fast a fire burns down or how easily it spreads, open its sheet and choose **Fire Settings** in the window's menu. For a second, separate fire, duplicate the Fire actor and drag it onto the map.
