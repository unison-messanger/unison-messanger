package app

import (
	"context"
	"time"

	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/infrastructure/media"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/repository"
)

func startMediaDeletionWorker(ctx context.Context, repo *repository.Repository, files *media.MediaService, log logger.Logger) func() {
	worker, cancel := context.WithCancel(ctx)
	finished := make(chan struct{})
	deleteFile := func(ctx context.Context, userID, key string) error {
		attempt, cancel := context.WithTimeout(ctx, 5*time.Second)
		defer cancel()
		return files.Delete(attempt, userID, key)
	}

	go func() {
		defer close(finished)
		ticker := time.NewTicker(time.Second)
		defer ticker.Stop()
		for {
			for worker.Err() == nil {
				processed, err := repo.ProcessMediaDeletion(worker, deleteFile)
				if err != nil && worker.Err() == nil {
					log.Warn("process queued avatar deletion", "error", err)
				}
				if !processed {
					break
				}
			}
			select {
			case <-worker.Done():
				return
			case <-ticker.C:
			}
		}
	}()
	return func() {
		cancel()
		<-finished
	}
}
