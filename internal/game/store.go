package game

import (
	"crypto/rand"
	"encoding/hex"
	"sync"

	"minotaur/internal/maze"
)

const defaultMaxSessions = 64

// Store holds active maze sessions in memory with bounded FIFO eviction
// so repeated maze generation never leaks unbounded memory.
type Store struct {
	mu       sync.RWMutex
	maxSize  int
	order    []string
	sessions map[string]*Session
}

// NewStore creates a bounded thread-safe session Store.
func NewStore(maxSize int) *Store {
	if maxSize <= 0 {
		maxSize = defaultMaxSessions
	}
	return &Store{
		maxSize:  maxSize,
		order:    make([]string, 0, maxSize),
		sessions: make(map[string]*Session, maxSize),
	}
}

// Create registers a new Session for res, evicting the oldest entry if full.
func (s *Store) Create(res *maze.GenerationResult) (*Session, error) {
	id := generateID()
	sess, err := NewSession(id, res)
	if err != nil {
		return nil, err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	for len(s.order) >= s.maxSize {
		oldest := s.order[0]
		s.order = s.order[1:]
		delete(s.sessions, oldest)
	}
	s.order = append(s.order, id)
	s.sessions[id] = sess
	return sess, nil
}

// Get returns the Session matching id, if present.
func (s *Store) Get(id string) (*Session, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	sess, ok := s.sessions[id]
	return sess, ok
}

func generateID() string {
	var buf [8]byte
	_, _ = rand.Read(buf[:])
	return hex.EncodeToString(buf[:])
}
