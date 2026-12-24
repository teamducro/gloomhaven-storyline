export default {
    startServer() {
        cy.intercept('GET', '**/sanctum/csrf-cookie', {
            statusCode: 204,
            body: ''
        }).as('csrf');
    },

    scenarios() {
        return cy.window().then((window) => window.app.scenarios);
    },

    achievements() {
        return cy.window().then((window) => window.app.achievements);
    },

    store() {
        return cy.window().then((window) => window.localStorage);
    },

    // Shared links import the campaign asynchronously and then redirect; wait for that before continuing.
    visitShared(url) {
        cy.visit(url);
        cy.location('hash').should('not.include', '#/shared/');
    },

    // Waits for the re-render, so assertions that don't retry see the read-only page.
    setReadOnly() {
        return cy.window().then((window) => {
            window.app.story = {
                read_only: true
            };
            return window.app.$nextTick();
        });
    },

    isNodeVisible(id) {
        cy.get('#node' + id).should(($node) => {
            expect($node).css('display', 'inline');
        });
    },

    isNodeHidden(id) {
        cy.get('#node' + id).should(($node) => {
            expect($node).css('display', 'none');
        });
    },

    isSideNodeHidden(id) {
        this.isNodeVisible(id);
        cy.get('#node' + id + '.opacity-50').should('be.visible');
    },

    isNodeOrSideNodeHidden(id) {
        cy.get('#node' + id).should(($node) => {
            if ($node.css('display') != 'none') {
                expect($node).class('opacity-50')
            } else {
                expect($node).css('display', 'none');
            }
        });
    },

    isNodeBlocked(id) {
        this.isNodeVisible(id);
        cy.get('#node' + id + '.blocked .blocked').should('be.visible');
    },

    isNodeRequired(id) {
        this.isNodeVisible(id);
        cy.get('#node' + id + '.required .required').should('be.visible');
    },

    isNodeComplete(id) {
        this.isNodeVisible(id);
        cy.get('#node' + id + '.complete').should('be.visible');
    },

    isNodeIncomplete(id) {
        this.isNodeVisible(id);
        cy.get('#node' + id + '.incomplete').should(($node) => {
            expect($node).css('display', 'inline');
        });
    },

    checkNodeState(id, state) {
        switch (state) {
            case "hidden":
                return this.isNodeOrSideNodeHidden(id);
            case "incomplete":
                return this.isNodeIncomplete(id);
            case "complete":
                return this.isNodeComplete(id);
            case "blocked":
                return this.isNodeBlocked(id);
            case "required":
                return this.isNodeRequired(id);
        }
    },

    completeScenario(id) {
        this.openScenario(id);
        cy.get('#scenario-content label').contains('Complete').click();
        this.closeModel();
    },

    incompleteScenario(id) {
        this.openScenario(id);
        cy.get('#scenario-content label').contains('Incomplete').click();
        this.closeModel();
    },

    lockSideScenario(id) {
        this.openScenario(id);
        cy.get('#scenario-content label').contains('Not unlocked').click();
        this.closeModel();
    },

    openScenario(id) {
        cy.get('#node' + id).click({force: true});
    },

    closeModel() {
        cy.get("body").then($body => {
            if ($body.find('.mdc-dialog.mdc-dialog--open button[data-mdc-dialog-action=close]').length > 0) {
                cy.get('.mdc-dialog.mdc-dialog--open button[data-mdc-dialog-action=close]')
                    .each($closeButton => {
                        $closeButton.trigger('click')
                    });
            }
            else {
                cy.get('body').click('left', {force: true});
            }
        });
    },

    isTracker() {
        cy.url().should('include', '/tracker');
    },

    assertCount(selector, count) {
        cy.get(selector).should(($list) => {
            expect($list).to.have.length(count);
        });
    },

    assertTableCount(table, count) {
        this.assertCount('#' + table + ' tbody tr', count);
    },

    enableGame(game) {
        cy.visit('/tracker/#/settings');
        if (game === 'gh2') {
            this.chooseEdition('gh2');
        } else {
            cy.get('#' + game + '-enabled').check();
        }
    },

    chooseEdition(game) {
        cy.visit('/tracker/#/settings');
        cy.get('#' + game + '-edition').check({force: true});
        cy.get('#' + game + '-edition').should('be.checked');
    },

    // Without a reload, instances cached before the switch stay alive, as for a player
    switchGame(game, reload = true) {
        cy.window().then((win) => {
            // Choosing the gh2 edition already switches to it
            if (win.app.game === game) {
                return;
            }
            cy.contains('button', /^\s*menu\s*$/).click();
            cy.get('.game-switch .mdc-select__anchor').click();
            cy.get('.' + game).click();
            if (reload) {
                cy.reload();
                // The router ignores URL changes until its first page is open
                cy.window().its('app.$route.matched').should('not.be.empty');
            } else {
                cy.window().its('app.game').should('eq', game);
            }
        });
    },

    // Sets scenarios of the open game, e.g. '1_c-2_i' for 1 complete and 2 incomplete
    setScenarios(states, options = {}) {
        // The query makes it load the page: with only another hash the options wouldn't apply
        cy.visit('/tracker/?set-scenarios#/story', options);
        // The last step of the boot sets the background
        cy.get('#bg').should('have.attr', 'style');
        cy.window().then(({app}) => {
            states.split('-').map(state => state.split('_')).forEach(([id, state]) =>
                app.scenarioRepository.changeState(Number(id), {c: 'complete', i: 'incomplete'}[state], false));
            app.scenarioRepository.scenarioValidator.validate();
            app.$bus.$emit('scenarios-updated');
        });
    },

    // An intercept doesn't see a file that is already in the HTTP cache
    clearBrowserCache() {
        cy.then(() => Cypress.automation('remote:debugger:protocol', {command: 'Network.clearBrowserCache'}));
    },

    openCharacter(character = 'Cragheart') {
        cy.get('.items-to-add-dropdown').click();
        cy.get('li.add-character').contains(character).click();
    },

    openAbilities(character = 'Cragheart', create = true) {
        if (create) {
            this.openCharacter(character);
        }

        cy.get('#desktop-character-menu').contains('Abilities').click();
    },

    // Call "cy.scrollTo" twice to make sure scrolling is performed as expected.
    scrollTo(to, force = false) {
        cy.scrollTo(0, to);
        cy.wait(500);
        cy.scrollTo(0, to);
        if (force) {
            this.scrollTo(to, false);
        }
    }
}
