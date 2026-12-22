// Package maze provides pure-Go data structures, spanning-tree solvers,
// deterministic step recording, and eleven classic maze generation algorithms.
//
// # Coordinate System
//
// Grids use zero-based top-left coordinates:
//   - (0, 0) is the top-left corner cell.
//   - +X moves East (right), from 0 to Width-1.
//   - +Y moves South (down), from 0 to Height-1.
//
// # Wall Bitmask Representation
//
// Every cell stores a 4-bit uint8 mask indicating which walls are present:
//   - Bit 0 (1): North
//   - Bit 1 (2): East
//   - Bit 2 (4): South
//   - Bit 3 (8): West
//
// Walls are always symmetric: if cell (x, y) has its East wall carved,
// cell (x+1, y) also has its West wall carved. Outer boundary walls are
// always preserved so the maze stays completely enclosed.
//
// # Perfect Maze (Spanning Tree) Invariant
//
// All eleven generators in this package produce "perfect" mazes:
//   - Exactly one simple path exists between any pair of cells.
//   - Every cell is reachable from (0, 0).
//   - The total number of internal carved passages equals Width*Height - 1.
package maze
