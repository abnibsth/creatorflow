package feature_test

import (
	"fmt"
	"net/http"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/actions"
	"app/models"
	"app/tests"
)

func TestRegisterCreatesUserWorkspaceAndOwnerAtomically(t *testing.T) {
	client := tests.New(t)

	res := client.PostJSON("/api/v1/auth/register", map[string]any{
		"name":                  "Raka Pratama",
		"email":                 "Raka.Pratama@Example.com",
		"password":              "Rahasia123!",
		"password_confirmation": "Rahasia123!",
		"workspace_name":        "Studio Raka",
	}).
		AssertCreated().
		AssertHeader("Cache-Control", "no-store").
		AssertJSONPath("data.user.name", "Raka Pratama").
		AssertJSONPath("data.user.email", "raka.pratama@example.com").
		AssertJSONMissingPath("data.user.password").
		AssertJSONPath("data.workspace.name", "Studio Raka").
		AssertJSONPath("data.workspace.timezone", "Asia/Jakarta").
		AssertJSONPath("data.workspace.role", "owner")

	client.AssertDatabaseHas("users", db.Values{
		"email": "raka.pratama@example.com",
		"name":  "Raka Pratama",
	})
	client.AssertDatabaseHas("workspaces", db.Values{
		"name":     "Studio Raka",
		"timezone": "Asia/Jakarta",
	})
	client.AssertDatabaseHas("workspace_members", db.Values{
		"role": "owner",
	})

	type registerEnvelope struct {
		Data struct {
			Workspace struct {
				ID string `json:"id"`
			} `json:"workspace"`
		} `json:"data"`
	}
	created := res.JSON[registerEnvelope]()

	client.GetJSON("/api/v1/me").
		AssertOK().
		AssertJSONPath("data.user.email", "raka.pratama@example.com").
		AssertJSONCount("data.workspaces", 1).
		AssertJSONPath("data.workspaces.0.id", created.Data.Workspace.ID)
}

func TestRegisterRejectsDuplicateEmailAndInvalidInput(t *testing.T) {
	client := tests.New(t)

	client.PostJSON("/api/v1/auth/register", map[string]any{
		"name":                  "A",
		"email":                 "bukan-email",
		"password":              "123",
		"password_confirmation": "beda",
	}).
		AssertStatus(http.StatusUnprocessableEntity).
		AssertJSONPath("error.code", "VALIDATION_ERROR").
		AssertJSONPathWhere("error.fields.name", func(msgs []string) bool { return len(msgs) > 0 }).
		AssertJSONPathWhere("error.fields.email", func(msgs []string) bool { return len(msgs) > 0 }).
		AssertJSONPathWhere("error.fields.password", func(msgs []string) bool { return len(msgs) > 0 })

	client.PostJSON("/api/v1/auth/register", map[string]any{
		"name":                  "Nadia Putri",
		"email":                 "nadia@example.com",
		"password":              "Rahasia123!",
		"password_confirmation": "Rahasia123!",
	}).AssertCreated()

	secondBrowser := client.NewBrowser()
	secondBrowser.PostJSON("/api/v1/auth/register", map[string]any{
		"name":                  "Nadia Lain",
		"email":                 "NADIA@example.com",
		"password":              "Rahasia123!",
		"password_confirmation": "Rahasia123!",
	}).
		AssertStatus(http.StatusUnprocessableEntity).
		AssertJSONPath("error.code", "VALIDATION_ERROR").
		AssertJSONPathWhere("error.fields.email", func(msgs []string) bool { return len(msgs) > 0 })
}

func TestLoginLogoutLifecycleAndRateLimiting(t *testing.T) {
	client := tests.New(t)

	_, workspace, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Budi Santoso",
		Email:    "budi@example.com",
		Password: "PasswordKuat123!",
	})
	if err != nil {
		t.Fatalf("register fixture failed: %v", err)
	}

	client.PostJSON("/api/v1/auth/login", map[string]any{
		"email":    "BUDI@example.com",
		"password": "PasswordKuat123!",
	}).
		AssertOK().
		AssertJSONPath("data.user.email", "budi@example.com").
		AssertJSONPath("data.workspaces.0.id", workspace.ID.String())

	client.GetJSON("/api/v1/me").
		AssertOK().
		AssertJSONPath("data.user.email", "budi@example.com")

	client.PostJSON("/api/v1/auth/logout", nil).
		AssertStatus(http.StatusNoContent)

	client.GetJSON("/api/v1/me").
		AssertStatus(http.StatusUnauthorized).
		AssertJSONPath("error.code", "UNAUTHENTICATED")

	attacker := client.NewBrowser().WithIP("203.0.113.50")
	for range 5 {
		attacker.PostJSON("/api/v1/auth/login", map[string]any{
			"email":    "budi@example.com",
			"password": "SalahPassword123!",
		}).AssertStatus(http.StatusUnprocessableEntity)
	}

	attacker.PostJSON("/api/v1/auth/login", map[string]any{
		"email":    "budi@example.com",
		"password": "PasswordKuat123!",
	}).
		AssertStatus(http.StatusTooManyRequests).
		AssertJSONPath("error.code", "TOO_MANY_REQUESTS")
}

func TestWorkspaceIsolationAndRoleAuthorization(t *testing.T) {
	client := tests.New(t)

	userA, workspaceA, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Kreator A",
		Email:    "kreator.a@example.com",
		Password: "PasswordA123!",
	})
	if err != nil {
		t.Fatalf("creating user A failed: %v", err)
	}

	userB, workspaceB, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Kreator B",
		Email:    "kreator.b@example.com",
		Password: "PasswordB123!",
	})
	if err != nil {
		t.Fatalf("creating user B failed: %v", err)
	}

	// Guests are rejected with 401.
	client.GetJSON("/api/v1/me").AssertStatus(http.StatusUnauthorized)
	client.GetJSON("/api/v1/workspaces").AssertStatus(http.StatusUnauthorized)
	client.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s", workspaceA.ID)).AssertStatus(http.StatusUnauthorized)
	client.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s/overview", workspaceA.ID)).AssertStatus(http.StatusUnauthorized)

	// User B cannot access or mutate User A's workspace (404 cross-tenant isolation).
	browserB := client.NewBrowser().ActingAs(&userB)
	browserB.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s", workspaceA.ID)).
		AssertStatus(http.StatusNotFound).
		AssertJSONPath("error.code", "NOT_FOUND")
	browserB.PatchJSON(fmt.Sprintf("/api/v1/workspaces/%s", workspaceA.ID), map[string]any{
		"name": "Diambil Alih",
	}).AssertStatus(http.StatusNotFound)
	browserB.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s/overview", workspaceA.ID)).
		AssertStatus(http.StatusNotFound)

	// User B can read their own workspace overview and settings.
	browserB.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s/overview", workspaceB.ID)).
		AssertOK().
		AssertJSONPath("data.workspace.id", workspaceB.ID.String()).
		AssertJSONPath("data.counts.ideas_unconverted", 0).
		AssertJSONPath("data.is_empty", true)

	// Add User B as an editor in Workspace A: allowed to view, forbidden to update settings.
	editorMembership := models.WorkspaceMember{
		WorkspaceID: workspaceA.ID,
		UserID:      userB.ID,
		Role:        models.RoleEditor,
	}
	if err := model.Create(client.Context(), &editorMembership); err != nil {
		t.Fatalf("adding editor membership failed: %v", err)
	}

	browserB.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s", workspaceA.ID)).
		AssertOK().
		AssertJSONPath("data.role", "editor")
	browserB.PatchJSON(fmt.Sprintf("/api/v1/workspaces/%s", workspaceA.ID), map[string]any{
		"name": "Editor Mencoba Ubah",
	}).
		AssertStatus(http.StatusForbidden).
		AssertJSONPath("error.code", "FORBIDDEN")

	// Owner A can update workspace name, timezone, and own profile; invalid timezone is rejected.
	browserA := client.NewBrowser().ActingAs(&userA)
	browserA.PatchJSON(fmt.Sprintf("/api/v1/workspaces/%s", workspaceA.ID), map[string]any{
		"name":     "Studio Konten A",
		"timezone": "Asia/Makassar",
	}).
		AssertOK().
		AssertJSONPath("data.name", "Studio Konten A").
		AssertJSONPath("data.timezone", "Asia/Makassar")

	browserA.PatchJSON(fmt.Sprintf("/api/v1/workspaces/%s", workspaceA.ID), map[string]any{
		"timezone": "Mars/Olympus",
	}).
		AssertStatus(http.StatusUnprocessableEntity).
		AssertJSONPath("error.code", "VALIDATION_ERROR")

	browserA.PatchJSON("/api/v1/me", map[string]any{
		"name": "Kreator A Baru",
	}).
		AssertOK().
		AssertJSONPath("data.user.name", "Kreator A Baru")

	client.AssertDatabaseHas("users", db.Values{
		"id":   userA.ID,
		"name": "Kreator A Baru",
	})
	client.AssertDatabaseHas("workspaces", db.Values{
		"id":       workspaceA.ID,
		"name":     "Studio Konten A",
		"timezone": "Asia/Makassar",
	})
}

func TestAPIMutationRejectsCrossSiteRequestWithoutCSRFToken(t *testing.T) {
	client := tests.New(t)

	client.WithHeader("Sec-Fetch-Site", "cross-site").
		PostJSON("/api/v1/auth/login", map[string]any{
			"email":    "siapa@example.com",
			"password": "Password123!",
		}).
		AssertStatus(http.StatusForbidden).
		AssertJSONPath("error.code", "CSRF_TOKEN_MISMATCH")
}
