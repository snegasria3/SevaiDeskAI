from backend.app.catalogue import load_catalogue

if __name__ == "__main__":
    print(f"{len(load_catalogue())} link-only entries validated, no executable rules enabled.")
