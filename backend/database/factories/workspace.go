package factories

import (
	"go.laravel.com/factory"

	"app/models"
)

var Workspace = factory.New(func(fake *factory.Faker) models.Workspace {
	return models.Workspace{
		Name:     fake.FirstName() + " Studio",
		Timezone: models.DefaultWorkspaceTimezone,
	}
})
