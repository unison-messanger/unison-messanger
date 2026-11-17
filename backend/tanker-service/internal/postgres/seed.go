package postgres

import (
	"context"
	"encoding/json"
	"fmt"
	"io/fs"
	"maps"
	"slices"
	"strings"

	"github.com/jackc/pgx/v5"
)

// Seed imports the initial catalogs from disk. Existing rows are preserved.
func Seed(ctx context.Context, db transactor, source fs.FS) error {
	var locales Locales
	if err := readSeedJSON(source, "locales.json", &locales); err != nil {
		return err
	}
	knownLocales := make(map[string]bool)
	var batch pgx.Batch
	for _, locale := range locales.Locales {
		if locale.Locale == "" || knownLocales[locale.Locale] {
			return fmt.Errorf("invalid locale entry %q in locales.json", locale.Locale)
		}
		knownLocales[locale.Locale] = true
		batch.Queue(`
			INSERT INTO tanker.locales (code, label, is_default)
			VALUES ($1, $2, $3 AND NOT EXISTS (SELECT 1 FROM tanker.locales WHERE is_default))
			ON CONFLICT DO NOTHING`, locale.Locale, locale.Label, locale.Locale == locales.DefaultLocale)
	}
	if !knownLocales[locales.DefaultLocale] {
		return fmt.Errorf("default locale %q is missing from locales.json", locales.DefaultLocale)
	}

	files, err := fs.Glob(source, "*/*.json")
	if err != nil {
		return err
	}
	if len(files) == 0 {
		return fmt.Errorf("translation seed contains no catalog files")
	}
	for _, file := range files {
		namespace, filename, _ := strings.Cut(file, "/")
		locale := strings.TrimSuffix(filename, ".json")
		if !knownLocales[locale] {
			return fmt.Errorf("%s uses an unregistered locale", file)
		}
		var messages map[string]*string
		if err := readSeedJSON(source, file, &messages); err != nil {
			return err
		}
		if messages == nil {
			return fmt.Errorf("%s must contain a JSON object", file)
		}
		batch.Queue(`INSERT INTO tanker.namespaces (name) VALUES ($1) ON CONFLICT DO NOTHING`, namespace)
		for _, key := range slices.Sorted(maps.Keys(messages)) {
			value := messages[key]
			if value == nil {
				return fmt.Errorf("%s translation %q must be a string", file, key)
			}
			batch.Queue(`
				INSERT INTO tanker.translations (namespace, locale, key, value)
				VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`, namespace, locale, key, *value)
		}
	}
	return transaction(ctx, db, func(tx pgx.Tx) error {
		return tx.SendBatch(ctx, &batch).Close()
	})
}

func readSeedJSON(source fs.FS, name string, target any) error {
	data, err := fs.ReadFile(source, name)
	if err != nil {
		return err
	}
	if err := json.Unmarshal(data, target); err != nil {
		return fmt.Errorf("parse %s: %w", name, err)
	}
	return nil
}
