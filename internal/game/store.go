package game

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"sync"

	"minotaur/internal/fifomap"
	"minotaur/internal/maze"
)

const defaultMaxSessions = 64

// Store holds active maze sessions in memory with bounded FIFO eviction
// so repeated maze generation never leaks unbounded memory.
type Store struct {
	mu       sync.Mutex
	sessions *fifomap.Map[string, *Session]
}

// NewStore creates a bounded thread-safe session Store.
func NewStore(maxSize int) *Store {
	if maxSize <= 0 {
		maxSize = defaultMaxSessions
	}
	sessions, err := fifomap.New[string, *Session](maxSize)
	if err != nil {
		// Unreachable because maxSize is guaranteed > 0 above.
		panic(err)
	}
	return &Store{
		sessions: sessions,
	}
}

// Create registers a new Session for res, evicting the oldest entry if full.
func (s *Store) Create(res *maze.GenerationResult) (*Session, error) {
	if res == nil {
		return nil, errors.New("generation result cannot be nil")
	}
	id, err := generateID()
	if err != nil {
		return nil, err
	}
	sess, err := NewSession(id, res)
	if err != nil {
		return nil, err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	for attempts := 0; attempts < 5; attempts++ {
		if _, exists := s.sessions.Get(id); !exists {
			break
		}
		id, err = generateID()
		if err != nil {
			return nil, err
		}
	}
	if _, exists := s.sessions.Get(id); exists {
		return nil, errors.New("failed to generate unique session ID")
	}
	sess.ID = id

	s.sessions.Set(id, sess)
	return sess, nil
}

// Get returns the Session matching id, if present.
func (s *Store) Get(id string) (*Session, bool) {
	return s.sessions.Get(id)
}

func generateID() (string, error) {
	var buf [8]byte
	if _, err := rand.Read(buf[:]); err != nil {
		return "", err
	}
	return hex.EncodeToString(buf[:]), nil
}
