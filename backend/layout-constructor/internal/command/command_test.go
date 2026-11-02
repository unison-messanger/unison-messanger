package command

import (
	"os"
	"path/filepath"
	"testing"
)

func TestReadDocumentUsesProtobufContractAndSemanticValidation(t *testing.T) {
	data, err := os.ReadFile("../../../contracts/layouts/v1/examples/ru/auth.json")
	if err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(t.TempDir(), "layout.json")
	if err := os.WriteFile(path, data, 0600); err != nil {
		t.Fatal(err)
	}
	document, err := ReadDocument(path)
	if err != nil || document.GetAuth().GetPhone().GetKey() != "phone" {
		t.Fatalf("valid protobuf publication failed: %v", err)
	}
	for _, invalid := range []string{
		`{"schemaVersion":1,"revision":"auth-ru-1","locale":"ru","auth":{},"unknown":true}`,
		`{"schemaVersion":1,"revision":"auth-ru-1","locale":"ru","auth":{}}`,
		`{"schemaVersion":1,"revision":"auth-ru-1","locale":"ru"}`,
	} {
		if err := os.WriteFile(path, []byte(invalid), 0600); err != nil {
			t.Fatal(err)
		}
		if _, err := ReadDocument(path); err == nil {
			t.Fatal("invalid publication accepted")
		}
	}
}
