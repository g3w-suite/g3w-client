@offline @core-runtime @responsive-workflows
Feature: Responsive application shell
  The global navigation and sidebar remain operable across screen and pointer profiles.

  Scenario Outline: Navigation follows the screen profile
    Then the application shell matches the "<profile>" screen profile
    Examples:
      | profile      |
      | desktop      |
      | touch-laptop |
      | tablet       |
      | phone        |
