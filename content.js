(function () {
    "use strict";

    const STYLE_ID = "lc-focus-syntax-style";
    const CONTAINER_CLASS = "lc-focus-highlight-container";
    const BUTTON_CLASS = "lc-focus-syntax-toggle";
    const OFF_CLASS = "lc-focus-syntax-off";
    const STORAGE_KEY = "syntaxHighlightingEnabled";
    const AUTO_BUTTON_TEXT = "Auto";
    const HIGHLIGHT_BUTTON_TEXT = "Highlight";

    const buttonClasses = [
        ["text-text-secondary", "text-brand-orange"],
        ["dark:text-text-secondary", "dark:text-dark-brand-orange"],
        ["", "hover:opacity-80"]
    ];
    const buttonIndicatorClasses = [
        ["bg-gray-6", "bg-brand-orange"],
        ["dark:bg-dark-gray-6", "dark:bg-dark-brand-orange"]
    ];

    let syntaxHighlightingEnabled = true;

    function refreshUi() {
        applySyntaxSetting();
        document.querySelectorAll("." + BUTTON_CLASS).forEach(updateButton);
    }

    function loadStoredSetting() {
        if (!chrome.storage || !chrome.storage.local) {
            return;
        }

        chrome.storage.local.get(STORAGE_KEY, function (result) {
            if (typeof result[STORAGE_KEY] === "boolean") {
                syntaxHighlightingEnabled = result[STORAGE_KEY];
                refreshUi();
            }
        });
    }

    function saveSetting() {
        if (!chrome.storage || !chrome.storage.local) {
            return;
        }

        chrome.storage.local.set({
            [STORAGE_KEY]: syntaxHighlightingEnabled
        });
    }

    function listenForChanges() {
        if (!chrome.storage || !chrome.storage.onChanged) {
            return;
        }

        chrome.storage.onChanged.addListener(function (changes, areaName) {
            if (areaName !== "local" || !changes[STORAGE_KEY]) {
                return;
            }

            const newValue = changes[STORAGE_KEY].newValue;
            syntaxHighlightingEnabled = typeof newValue === "boolean" ? newValue : true;
            refreshUi();
        });
    }

    function injectStyles() {
        if (document.getElementById(STYLE_ID)) {
            return;
        }

        const style = document.createElement("style");
        style.id = STYLE_ID;
        style.textContent = `
            .${OFF_CLASS} .monaco-editor .view-lines span[class*="mtk"],
            .${OFF_CLASS} .monaco-editor .view-lines span[class*="bracket-highlighting"] {
                color: inherit !important;
                font-style: inherit !important;
                font-weight: inherit !important;
            }
        `;

        (document.head || document.documentElement).appendChild(style);
    }

    function applySyntaxSetting() {
        document.documentElement.classList.toggle(OFF_CLASS, !syntaxHighlightingEnabled);
    }

    function replaceClass(element, oldToken, newToken) {
        if (oldToken !== "" && newToken !== "") {
            element.classList.replace(oldToken, newToken);
            return;
        }

        if (oldToken !== "") {
            element.classList.remove(oldToken);
        }

        if (newToken !== "") {
            element.classList.add(newToken);
        }
    }

    function replaceButtonClasses(button, oldTokenIndex, newTokenIndex) {
        for (const pair of buttonClasses) {
            replaceClass(button, pair[oldTokenIndex], pair[newTokenIndex]);
        }

        const indicator = button.getElementsByClassName(
            buttonIndicatorClasses[0][oldTokenIndex]
        )[0];

        if (!indicator) {
            return;
        }

        for (const pair of buttonIndicatorClasses) {
            replaceClass(indicator, pair[oldTokenIndex], pair[newTokenIndex]);
        }
    }

    function updateButton(button) {
        if (!button) {
            return;
        }

        if (syntaxHighlightingEnabled) {
            replaceButtonClasses(button, 0, 1);
        } else {
            replaceButtonClasses(button, 1, 0);
        }

        button.setAttribute("aria-pressed", String(syntaxHighlightingEnabled));
    }

    function toggleSyntaxHighlighting() {
        syntaxHighlightingEnabled = !syntaxHighlightingEnabled;
        refreshUi();
        saveSetting();
    }

    function replaceButtonLabel(button, from, to) {
        const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);

        while (walker.nextNode()) {
            const node = walker.currentNode;

            if (node.nodeValue.trim() === from) {
                node.nodeValue = node.nodeValue.replace(from, to);
                return;
            }
        }
    }

    function findAutoButton() {
        const root = document.getElementById("editor") || document.body;
        const buttons = root.querySelectorAll("button");

        for (const button of buttons) {
            if (button.textContent.trim() === AUTO_BUTTON_TEXT) {
                return button;
            }
        }

        return null;
    }

    function findButtonContainer(autoButton) {
        const root = document.getElementById("editor") || document.body;
        let container = autoButton;

        while (
            container !== root &&
            container.parentElement &&
            container.parentElement !== root &&
            container.parentElement.querySelectorAll("button").length === 1
        ) {
            container = container.parentElement;
        }

        return container;
    }

    function createHighlightContainer(autoContainer) {
        const container = autoContainer.cloneNode(true);
        container.classList.add(CONTAINER_CLASS);

        const button = container.querySelector("button");

        if (!button) {
            return null;
        }

        button.classList.add(BUTTON_CLASS);
        button.removeAttribute("id");
        button.setAttribute("title", "Toggle syntax highlighting");
        button.setAttribute("aria-label", "Toggle syntax highlighting");
        replaceButtonLabel(button, AUTO_BUTTON_TEXT, HIGHLIGHT_BUTTON_TEXT);

        button.addEventListener("click", function (event) {
            event.preventDefault();
            event.stopPropagation();
            toggleSyntaxHighlighting();
        });

        updateButton(button);
        return container;
    }

    function ensureHighlightButton() {
        injectStyles();
        applySyntaxSetting();

        const autoButton = findAutoButton();

        if (!autoButton) {
            return;
        }

        const autoContainer = findButtonContainer(autoButton);
        const existingContainer = autoContainer.nextElementSibling;

        if (existingContainer && existingContainer.classList.contains(CONTAINER_CLASS)) {
            updateButton(existingContainer.querySelector("." + BUTTON_CLASS));
            return;
        }

        document.querySelectorAll("." + CONTAINER_CLASS).forEach(function (container) {
            container.remove();
        });

        const container = createHighlightContainer(autoContainer);

        if (!container) {
            return;
        }

        autoContainer.insertAdjacentElement("afterend", container);
    }

    loadStoredSetting();
    listenForChanges();
    ensureHighlightButton();
    window.setInterval(ensureHighlightButton, 500);

    document.addEventListener("keydown", function (event) {

        // Only plain "C"
        if (
            event.key.toLowerCase() === "c" &&
            !event.ctrlKey &&
            !event.altKey &&
            !event.shiftKey &&
            !event.metaKey
        ) {
            // Don't interfere when already typing in the editor
            const target = event.target;

            if (
                target.tagName === "TEXTAREA" ||
                target.tagName === "INPUT" ||
                target.isContentEditable
            ) {
                return;
            }

            event.preventDefault();
            event.stopPropagation();

            const editor = document.querySelector(".monaco-editor");

            if (!editor) {
                console.log("LeetCode editor not found.");
                return;
            }

            const textarea = editor.querySelector("textarea");

            if (textarea) {
                textarea.focus();
            } else {
                editor.click();
            }
        }
    });
})();
