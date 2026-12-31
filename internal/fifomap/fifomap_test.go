// Code vendored from Personal Code Library (pcl).
// Entry: cache/fifomap@1.0.0 (6a8417d1)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package fifomap

import (
	"errors"
	"fmt"
	"slices"
	"sync"
	"testing"
)

func TestNewInvalidCapacity(t *testing.T) {
	for _, capVal := range []int{0, -1, -100} {
		if _, err := New[string, int](capVal); !errors.Is(err, ErrInvalidCapacity) {
			t.Errorf("New(%d) error = %v, want ErrInvalidCapacity", capVal, err)
		}
	}

	m, err := New[string, int](4)
	if err != nil {
		t.Fatalf("New(4) unexpected error: %v", err)
	}
	if m.Len() != 0 || m.Cap() != 4 {
		t.Fatalf("New(4) Len=%d Cap=%d, want 0, 4", m.Len(), m.Cap())
	}
}

func TestSetGetFIFOEviction(t *testing.T) {
	m, _ := New[string, int](3)

	for i, k := range []string{"a", "b", "c"} {
		if _, _, evicted := m.Set(k, i+1); evicted {
			t.Fatalf("Set(%q) unexpectedly evicted", k)
		}
	}
	if got := m.Keys(); !slices.Equal(got, []string{"a", "b", "c"}) {
		t.Fatalf("Keys() = %v, want [a b c]", got)
	}

	evKey, evVal, evicted := m.Set("d", 4)
	if !evicted || evKey != "a" || evVal != 1 {
		t.Fatalf("Set(d) = (%q, %d, %v), want (\"a\", 1, true)", evKey, evVal, evicted)
	}
	if _, ok := m.Get("a"); ok {
		t.Fatalf("Get(a) succeeded after eviction")
	}
	if v, ok := m.Get("d"); !ok || v != 4 {
		t.Fatalf("Get(d) = (%d, %v), want (4, true)", v, ok)
	}
	if got := m.Keys(); !slices.Equal(got, []string{"b", "c", "d"}) {
		t.Fatalf("Keys() = %v, want [b c d]", got)
	}
}

func TestSetUpdateInPlace(t *testing.T) {
	m, _ := New[string, int](2)
	m.Set("a", 1)
	m.Set("b", 2)

	// Updating "a" must not evict or move "a" to the back.
	if _, _, evicted := m.Set("a", 10); evicted {
		t.Fatalf("updating existing key unexpectedly evicted")
	}
	if v, ok := m.Get("a"); !ok || v != 10 {
		t.Fatalf("Get(a) = (%d, %v), want (10, true)", v, ok)
	}
	if got := m.Keys(); !slices.Equal(got, []string{"a", "b"}) {
		t.Fatalf("Keys() after update = %v, want [a b]", got)
	}

	// Next new key must still evict "a" with its updated value.
	evKey, evVal, evicted := m.Set("c", 3)
	if !evicted || evKey != "a" || evVal != 10 {
		t.Fatalf("Set(c) = (%q, %d, %v), want (\"a\", 10, true)", evKey, evVal, evicted)
	}
}

func TestDeleteAndClear(t *testing.T) {
	m, _ := New[string, int](2)
	m.Set("a", 1)
	m.Set("b", 2)

	if !m.Delete("a") {
		t.Fatalf("Delete(a) = false, want true")
	}
	if m.Delete("a") {
		t.Fatalf("repeat Delete(a) = true, want false")
	}
	if m.Len() != 1 {
		t.Fatalf("Len() = %d, want 1", m.Len())
	}

	// Slot freed by Delete should prevent eviction.
	if _, _, evicted := m.Set("c", 3); evicted {
		t.Fatalf("Set(c) unexpectedly evicted after Delete")
	}

	m.Clear()
	if m.Len() != 0 {
		t.Fatalf("Len() after Clear = %d, want 0", m.Len())
	}
	if got := m.Keys(); len(got) != 0 {
		t.Fatalf("Keys() after Clear = %v, want empty", got)
	}
}

func TestOnEvictReentrant(t *testing.T) {
	var m *Map[string, int]
	var evictedKeys []string
	var evictedVals []int

	var err error
	m, err = New[string, int](2, Options[string, int]{
		OnEvict: func(key string, value int) {
			evictedKeys = append(evictedKeys, key)
			evictedVals = append(evictedVals, value)
			// Re-entrant calls must not deadlock because mutex is already released.
			_ = m.Len()
			_ = m.Keys()
			_, _ = m.Get(key)
		},
	})
	if err != nil {
		t.Fatalf("New unexpected error: %v", err)
	}

	m.Set("a", 1)
	m.Set("b", 2)
	m.Set("c", 3)

	if !slices.Equal(evictedKeys, []string{"a"}) || !slices.Equal(evictedVals, []int{1}) {
		t.Fatalf("evicted = (%v, %v), want ([a], [1])", evictedKeys, evictedVals)
	}
}

func TestConcurrentAccess(t *testing.T) {
	m, _ := New[int, int](16)
	var wg sync.WaitGroup

	for g := 0; g < 8; g++ {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			for i := 0; i < 100; i++ {
				key := (id*100 + i) % 32
				m.Set(key, i)
				_, _ = m.Get(key)
				if i%7 == 0 {
					m.Delete(key)
				}
				if i%13 == 0 {
					_ = m.Keys()
				}
				if m.Len() > m.Cap() {
					t.Errorf("Len() %d exceeded Cap() %d", m.Len(), m.Cap())
				}
			}
		}(g)
	}
	wg.Wait()

	if m.Len() > m.Cap() {
		t.Fatalf("final Len() %d exceeded Cap() %d", m.Len(), m.Cap())
	}
}

func ExampleMap() {
	m, _ := New[string, int](2)
	m.Set("a", 1)
	m.Set("b", 2)
	evKey, evVal, evicted := m.Set("c", 3)
	fmt.Println(evKey, evVal, evicted, m.Keys())
	// Output:
	// a 1 true [b c]
}
