package models

import (
	"time"
	"uuid"
)

type WorkspaceRole string

const (
	RoleOwner  WorkspaceRole = "owner"
	RoleEditor WorkspaceRole = "editor"
	RoleViewer WorkspaceRole = "viewer"
)

func (r WorkspaceRole) IsOwner() bool {
	return r == RoleOwner
}

func (r WorkspaceRole) CanEdit() bool {
	return r == RoleOwner || r == RoleEditor
}

const DefaultWorkspaceTimezone = "Asia/Jakarta"

type Workspace struct {
	ID        uuid.UUID `json:"id"`
	Name      string    `json:"name"`
	Timezone  string    `json:"timezone" db:",default"`
	OwnerID   uuid.UUID `json:"owner_id"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

type WorkspaceMember struct {
	ID          uuid.UUID     `json:"id"`
	WorkspaceID uuid.UUID     `json:"workspace_id"`
	UserID      uuid.UUID     `json:"user_id"`
	Role        WorkspaceRole `json:"role"`
	CreatedAt   time.Time     `json:"created_at"`
	UpdatedAt   time.Time     `json:"updated_at"`

	Workspace *Workspace `json:"workspace,omitzero" model:"belongs_to"`
	User      *User      `json:"user,omitzero" model:"belongs_to"`
}

type WorkspaceSummary struct {
	ID        uuid.UUID     `json:"id"`
	Name      string        `json:"name"`
	Timezone  string        `json:"timezone"`
	OwnerID   uuid.UUID     `json:"owner_id"`
	Role      WorkspaceRole `json:"role"`
	CreatedAt time.Time     `json:"created_at"`
	UpdatedAt time.Time     `json:"updated_at"`
}

func NewWorkspaceSummary(workspace Workspace, role WorkspaceRole) WorkspaceSummary {
	return WorkspaceSummary{
		ID:        workspace.ID,
		Name:      workspace.Name,
		Timezone:  workspace.Timezone,
		OwnerID:   workspace.OwnerID,
		Role:      role,
		CreatedAt: workspace.CreatedAt,
		UpdatedAt: workspace.UpdatedAt,
	}
}
