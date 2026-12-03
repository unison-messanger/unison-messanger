package domain

import "time"

type ModerationAccount struct {
	ID        string
	Phone     string
	Status    string
	CreatedAt time.Time
}

type AbuseReport struct {
	ID           string
	ReporterID   string
	TargetUserID string
	Reason       string
	Outcome      string
	CreatedAt    time.Time
	ReviewedAt   *time.Time
	ReviewedBy   string
}

type SecurityAuditEvent struct {
	ID        int64
	Source    string
	Action    string
	ActorID   string
	TargetID  string
	CreatedAt time.Time
}
