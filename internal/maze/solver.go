package maze

// ComputeDistances runs a Breadth-First Search (BFS) from start across all open
// passages in g. It returns:
//   - distances: row-major slice of shortest step counts from start (-1 if unreachable)
//   - farthest: the cell with the maximum shortest-path distance from start
//   - maxDist: that maximum distance in steps
//
// In a perfect maze, placing the Goal at the farthest cell from Start guarantees
// the player always gets an engaging route across the maze. The distance field
// also powers the optional heatmap overlay in the UI.
func ComputeDistances(g *Grid, start Coord) (distances []int, farthest Coord, maxDist int) {
	total := g.Width * g.Height
	distances = make([]int, total)
	for i := range distances {
		distances[i] = -1
	}
	if !g.InBounds(start) {
		return distances, Coord{}, -1
	}

	queue := make([]Coord, 0, total)
	startIdx := g.Index(start)
	distances[startIdx] = 0
	queue = append(queue, start)
	farthest = start
	maxDist = 0

	for head := 0; head < len(queue); head++ {
		cur := queue[head]
		curDist := distances[g.Index(cur)]

		if curDist > maxDist {
			maxDist = curDist
			farthest = cur
		}

		for _, d := range AllDirections {
			if !g.CanMove(cur, d) {
				continue
			}
			next, _ := g.Neighbor(cur, d)
			nextIdx := g.Index(next)
			if distances[nextIdx] != -1 {
				continue
			}
			distances[nextIdx] = curDist + 1
			queue = append(queue, next)
		}
	}

	return distances, farthest, maxDist
}

// SolveBFS returns the shortest sequence of adjacent open cells from start to goal
// inclusive. If goal is unreachable, it returns nil.
//
// In a spanning-tree (perfect) maze, there is only one simple path between any two
// cells, so BFS uniquely identifies it in O(Width × Height) time.
func SolveBFS(g *Grid, start, goal Coord) []Coord {
	if !g.InBounds(start) || !g.InBounds(goal) {
		return nil
	}
	if start == goal {
		return []Coord{start}
	}

	total := g.Width * g.Height
	visited := make([]bool, total)
	parent := make([]int, total)
	for i := range parent {
		parent[i] = -1
	}

	startIdx := g.Index(start)
	goalIdx := g.Index(goal)
	visited[startIdx] = true

	queue := make([]Coord, 0, total)
	queue = append(queue, start)
	found := false

	for head := 0; head < len(queue); head++ {
		cur := queue[head]
		curIdx := g.Index(cur)
		if curIdx == goalIdx {
			found = true
			break
		}

		for _, d := range AllDirections {
			if !g.CanMove(cur, d) {
				continue
			}
			next, _ := g.Neighbor(cur, d)
			nextIdx := g.Index(next)
			if visited[nextIdx] {
				continue
			}
			visited[nextIdx] = true
			parent[nextIdx] = curIdx
			queue = append(queue, next)
		}
	}

	if !found {
		return nil
	}

	// Reconstruct the path backward from goal to start, then reverse in place.
	path := make([]Coord, 0, 32)
	for idx := goalIdx; idx != -1; idx = parent[idx] {
		path = append(path, g.CoordAt(idx))
	}
	for i, j := 0, len(path)-1; i < j; i, j = i+1, j-1 {
		path[i], path[j] = path[j], path[i]
	}
	return path
}

// ComputeWeaveDistances runs BFS from start while respecting non-planar weave bridges:
// entering a bridge cell forces straight-through travel onto the far side (cost 2).
// Bridge cells are never chosen as the farthest Goal cell.
func ComputeWeaveDistances(g *Grid, weave []uint8, start Coord) (distances []int, farthest Coord, maxDist int) {
	if len(weave) != g.Width*g.Height {
		return ComputeDistances(g, start)
	}
	total := g.Width * g.Height
	distances = make([]int, total)
	for i := range distances {
		distances[i] = -1
	}
	if !g.InBounds(start) {
		return distances, Coord{}, -1
	}

	queue := make([]Coord, 0, total)
	distances[g.Index(start)] = 0
	queue = append(queue, start)
	farthest = start
	maxDist = 0

	for head := 0; head < len(queue); head++ {
		cur := queue[head]
		curIdx := g.Index(cur)
		curDist := distances[curIdx]

		if weave[curIdx] == WeaveNone && curDist > maxDist {
			maxDist = curDist
			farthest = cur
		}

		for _, d := range AllDirections {
			if !g.CanMove(cur, d) {
				continue
			}
			n1, _ := g.Neighbor(cur, d)
			n1Idx := g.Index(n1)
			if weave[n1Idx] != WeaveNone {
				// Straight-through bridge crossing (cannot turn inside a bridge cell).
				if !g.CanMove(n1, d) {
					continue
				}
				n2, _ := g.Neighbor(n1, d)
				n2Idx := g.Index(n2)
				if distances[n2Idx] != -1 {
					continue
				}
				distances[n2Idx] = curDist + 2
				queue = append(queue, n2)
				continue
			}
			if distances[n1Idx] != -1 {
				continue
			}
			distances[n1Idx] = curDist + 1
			queue = append(queue, n1)
		}
	}

	return distances, farthest, maxDist
}

// SolveWeaveBFS returns the shortest valid path from start to goal across weave
// bridges, including each traversed bridge cell so the UI solution line runs
// continuously over/under intersections.
func SolveWeaveBFS(g *Grid, weave []uint8, start, goal Coord) []Coord {
	if len(weave) != g.Width*g.Height {
		return SolveBFS(g, start, goal)
	}
	if !g.InBounds(start) || !g.InBounds(goal) {
		return nil
	}
	if start == goal {
		return []Coord{start}
	}

	total := g.Width * g.Height
	visited := make([]bool, total)
	parent := make([]int, total)
	via := make([]int, total)
	for i := range parent {
		parent[i] = -1
		via[i] = -1
	}

	startIdx := g.Index(start)
	goalIdx := g.Index(goal)
	visited[startIdx] = true

	queue := make([]Coord, 0, total)
	queue = append(queue, start)
	found := false

	for head := 0; head < len(queue); head++ {
		cur := queue[head]
		curIdx := g.Index(cur)
		if curIdx == goalIdx {
			found = true
			break
		}

		for _, d := range AllDirections {
			if !g.CanMove(cur, d) {
				continue
			}
			n1, _ := g.Neighbor(cur, d)
			n1Idx := g.Index(n1)
			if weave[n1Idx] != WeaveNone {
				if !g.CanMove(n1, d) {
					continue
				}
				n2, _ := g.Neighbor(n1, d)
				n2Idx := g.Index(n2)
				if visited[n2Idx] {
					continue
				}
				visited[n2Idx] = true
				parent[n2Idx] = curIdx
				via[n2Idx] = n1Idx
				queue = append(queue, n2)
				continue
			}
			if visited[n1Idx] {
				continue
			}
			visited[n1Idx] = true
			parent[n1Idx] = curIdx
			queue = append(queue, n1)
		}
	}

	if !found {
		return nil
	}

	path := make([]Coord, 0, 32)
	for idx := goalIdx; idx != -1; idx = parent[idx] {
		path = append(path, g.CoordAt(idx))
		if via[idx] != -1 {
			path = append(path, g.CoordAt(via[idx]))
		}
	}
	for i, j := 0, len(path)-1; i < j; i, j = i+1, j-1 {
		path[i], path[j] = path[j], path[i]
	}
	return path
}
