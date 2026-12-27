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

	queue := make([]int, 0, total)
	startIdx := g.Index(start)
	distances[startIdx] = 0
	queue = append(queue, startIdx)
	farthestIdx := startIdx
	maxDist = 0

	w := g.Width
	for head := 0; head < len(queue); head++ {
		curIdx := queue[head]
		curDist := distances[curIdx]

		if curDist > maxDist {
			maxDist = curDist
			farthestIdx = curIdx
		}

		cur := Coord{X: curIdx % w, Y: curIdx / w}
		for _, d := range AllDirections {
			if !g.CanMove(cur, d) {
				continue
			}
			next, _ := g.Neighbor(cur, d)
			nextIdx := next.Y*w + next.X
			if distances[nextIdx] != -1 {
				continue
			}
			distances[nextIdx] = curDist + 1
			queue = append(queue, nextIdx)
		}
	}

	return distances, g.CoordAt(farthestIdx), maxDist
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

	queue := make([]int, 0, total)
	queue = append(queue, startIdx)
	found := false

	w := g.Width
	for head := 0; head < len(queue); head++ {
		curIdx := queue[head]
		if curIdx == goalIdx {
			found = true
			break
		}

		cur := Coord{X: curIdx % w, Y: curIdx / w}
		for _, d := range AllDirections {
			if !g.CanMove(cur, d) {
				continue
			}
			next, _ := g.Neighbor(cur, d)
			nextIdx := next.Y*w + next.X
			if visited[nextIdx] {
				continue
			}
			visited[nextIdx] = true
			parent[nextIdx] = curIdx
			queue = append(queue, nextIdx)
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

// ComputeWeaveDistances runs exact O(V + E) shortest-path search from start
// using Dial's 3-bucket queue while respecting non-planar weave bridges:
// entering a bridge cell forces straight-through travel onto the far side (cost 2),
// while normal steps cost 1. Bridge cells are never chosen as the farthest Goal cell.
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

	startIdx := g.Index(start)
	distances[startIdx] = 0
	farthestIdx := startIdx
	maxDist = 0

	var buckets [3][]int
	buckets[0] = append(buckets[0], startIdx)
	pending := 1
	w := g.Width

	for dist := 0; pending > 0; dist++ {
		b := dist % 3
		q := buckets[b]
		if len(q) == 0 {
			continue
		}
		buckets[b] = q[:0]
		pending -= len(q)

		for _, curIdx := range q {
			if distances[curIdx] < dist {
				continue // stale entry superseded by shorter path
			}
			if weave[curIdx] == WeaveNone && dist > maxDist {
				maxDist = dist
				farthestIdx = curIdx
			}

			cur := Coord{X: curIdx % w, Y: curIdx / w}
			for _, d := range AllDirections {
				if !g.CanMove(cur, d) {
					continue
				}
				n1, _ := g.Neighbor(cur, d)
				n1Idx := n1.Y*w + n1.X
				if weave[n1Idx] != WeaveNone {
					// Straight-through bridge crossing (cannot turn inside a bridge cell).
					if !g.CanMove(n1, d) {
						continue
					}
					n2, _ := g.Neighbor(n1, d)
					n2Idx := n2.Y*w + n2.X
					nd := dist + 2
					if distances[n2Idx] == -1 || nd < distances[n2Idx] {
						distances[n2Idx] = nd
						nb := nd % 3
						buckets[nb] = append(buckets[nb], n2Idx)
						pending++
					}
					continue
				}
				nd := dist + 1
				if distances[n1Idx] == -1 || nd < distances[n1Idx] {
					distances[n1Idx] = nd
					nb := nd % 3
					buckets[nb] = append(buckets[nb], n1Idx)
					pending++
				}
			}
		}
	}

	return distances, g.CoordAt(farthestIdx), maxDist
}

// SolveWeaveBFS returns the exact shortest valid path from start to goal across
// weave bridges using Dial's 3-bucket queue (normal edge cost 1, bridge crossing
// cost 2), including each traversed bridge cell so the UI solution line runs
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
	distances := make([]int, total)
	parent := make([]int, total)
	via := make([]int, total)
	for i := range distances {
		distances[i] = -1
		parent[i] = -1
		via[i] = -1
	}

	startIdx := g.Index(start)
	goalIdx := g.Index(goal)
	distances[startIdx] = 0

	var buckets [3][]int
	buckets[0] = append(buckets[0], startIdx)
	pending := 1
	found := false
	w := g.Width

	for dist := 0; pending > 0 && !found; dist++ {
		b := dist % 3
		q := buckets[b]
		if len(q) == 0 {
			continue
		}
		buckets[b] = q[:0]
		pending -= len(q)

		for _, curIdx := range q {
			if distances[curIdx] < dist {
				continue
			}
			if curIdx == goalIdx {
				found = true
				break
			}

			cur := Coord{X: curIdx % w, Y: curIdx / w}
			for _, d := range AllDirections {
				if !g.CanMove(cur, d) {
					continue
				}
				n1, _ := g.Neighbor(cur, d)
				n1Idx := n1.Y*w + n1.X
				if weave[n1Idx] != WeaveNone {
					if !g.CanMove(n1, d) {
						continue
					}
					n2, _ := g.Neighbor(n1, d)
					n2Idx := n2.Y*w + n2.X
					nd := dist + 2
					if distances[n2Idx] == -1 || nd < distances[n2Idx] {
						distances[n2Idx] = nd
						parent[n2Idx] = curIdx
						via[n2Idx] = n1Idx
						nb := nd % 3
						buckets[nb] = append(buckets[nb], n2Idx)
						pending++
					}
					continue
				}
				nd := dist + 1
				if distances[n1Idx] == -1 || nd < distances[n1Idx] {
					distances[n1Idx] = nd
					parent[n1Idx] = curIdx
					via[n1Idx] = -1
					nb := nd % 3
					buckets[nb] = append(buckets[nb], n1Idx)
					pending++
				}
			}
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
