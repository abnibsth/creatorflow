package feature_test

import (
	"net/http"
	"testing"

	"app/tests"
)

func TestLegacyVersionEndpointIsDisabledAndHealthLiveResponds(t *testing.T) {
	client := tests.New(t)

	client.GetJSON("/api/version").
		AssertStatus(http.StatusNotFound).
		AssertJSONPath("error.code", "NOT_FOUND")

	client.GetJSON("/api/v1/health/live").
		AssertOK().
		AssertJSONPath("data.status", "ok").
		AssertJSONPath("data.service", "creatorflow-api")
}
