package ideaconversions

import (
	"net/http"

	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/api"
	workspacectx "app/workspaces"
)

type conversionPayload struct {
	Content          models.ContentListItem `json:"content"`
	AlreadyConverted bool                   `json:"already_converted"`
}

func Store(r *web.Request) *web.Response {
	ideaID, ok := api.ParsePathUUID(r, "idea")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)

	content, alreadyConverted, err := actions.ConvertIdeaToContent(r, access.Workspace.ID, ideaID, user.ID)
	if err != nil {
		return web.Fail(err)
	}

	item, err := actions.LoadContentItem(r, access.Workspace.ID, content.ID)
	if err != nil {
		return web.Fail(err)
	}

	payload := conversionPayload{
		Content:          item,
		AlreadyConverted: alreadyConverted,
	}

	if alreadyConverted {
		return api.OK(payload).WithHeader("Cache-Control", "no-store")
	}

	return api.Created(payload).WithHeader("Cache-Control", "no-store")
}
