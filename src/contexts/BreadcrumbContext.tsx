import React from "react";
import { createContext, useContext, useState, ReactNode, useCallback } from "react";

interface BreadcrumbContextType {
	customLabels: Record<string, string>;
	setCustomLabel: (path: string, label: string) => void;
	clearCustomLabel: (path: string) => void;
	/** Texto que acompaña al título grande sin recortarse (ej. el número de expediente). */
	customSuffixes: Record<string, string>;
	setCustomSuffix: (path: string, suffix: string | null) => void;
}

const BreadcrumbContext = createContext<BreadcrumbContextType | undefined>(undefined);

interface BreadcrumbProviderProps {
	children: ReactNode;
}

export const BreadcrumbProvider = ({ children }: BreadcrumbProviderProps) => {
	const [customLabels, setCustomLabels] = useState<Record<string, string>>({});

	const setCustomLabel = useCallback((path: string, label: string) => {
		setCustomLabels((prev) => (prev[path] === label ? prev : { ...prev, [path]: label }));
	}, []);

	const clearCustomLabel = useCallback((path: string) => {
		setCustomLabels((prev) => {
			const newLabels = { ...prev };
			delete newLabels[path];
			return newLabels;
		});
	}, []);

	const [customSuffixes, setCustomSuffixes] = useState<Record<string, string>>({});

	const setCustomSuffix = useCallback((path: string, suffix: string | null) => {
		setCustomSuffixes((prev) => {
			if (!suffix) {
				if (!(path in prev)) return prev;
				const next = { ...prev };
				delete next[path];
				return next;
			}
			if (prev[path] === suffix) return prev;
			return { ...prev, [path]: suffix };
		});
	}, []);

	return (
		<BreadcrumbContext.Provider value={{ customLabels, setCustomLabel, clearCustomLabel, customSuffixes, setCustomSuffix }}>
			{children}
		</BreadcrumbContext.Provider>
	);
};

export const useBreadcrumb = () => {
	const context = useContext(BreadcrumbContext);
	if (context === undefined) {
		throw new Error("useBreadcrumb must be used within a BreadcrumbProvider");
	}
	return context;
};
