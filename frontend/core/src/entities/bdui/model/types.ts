export interface ThemedValue {
    dark: string;
    light: string;
}

export interface BottomSheetLabel {
    value: string;
    color: ThemedValue;
}

export interface BottomSheetItem {
    image: ThemedValue;
    label: BottomSheetLabel;
    link: string;
}

export interface BottomSheetResponse {
    items: BottomSheetItem[];
}
