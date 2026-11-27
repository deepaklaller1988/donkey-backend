"use strict";

/** DU-100 — user prefs columns (run via sequelize-cli; not executed by cloud agents). */

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("users", "locale", {
      type: Sequelize.STRING(8),
      allowNull: false,
      defaultValue: "en",
    });
    await queryInterface.addColumn("users", "show_continue_watching_on_home", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn("users", "show_continue_watching_on_home");
    await queryInterface.removeColumn("users", "locale");
  },
};
