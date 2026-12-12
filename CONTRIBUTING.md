## Contributing to Kendo Tournament Manager

[fork]: https://github.com/softwaremagico/KendoTournamentManager/fork

[pr]: https://github.com/softwaremagico/KendoTournamentManager/compare

[cc]: https://www.conventionalcommits.org/en/v1.0.0/#summary


We are pleased that you are considering contributing to the Kendo Tournament Manager project.

Contributions to this project are [released](https://help.github.com/articles/github-terms-of-service/#6-contributions-under-repository-license) to the public
under the [project's open source license](LICENSE).
All contributions to this project are made available to the public under the project's open source license, as outlined in this project's [LICENSE](LICENSE)
file and in accordance with GitHub's [terms of service](https://help.github.com/articles/github-terms-of-service/#6-contributions-under-repository-license)
regarding contributions.

Please be advised that this project adheres to a [Contributor Covenant Code of Conduct](CODE_OF_CONDUCT.md). By participating, you agree to comply with its
provisions.

## Submitting a pull request

1. Fork the repository using the following link: [fork][fork] and clone it locally.
2. Create a new branch, ensuring that you follow the [conventional commit](cc) naming convention for your branch.
   > `git checkout -b my-branch-name`
3. Implement your changes and preview them locally.
4. Push your branch to your forked repository and submit a pull request via this link: [pr][pr].

To enhance the chances of your pull request being accepted, please consider the following recommendations:

- Review existing documentation thoroughly.
- Adhere closely to the style and formatting conventions used in the current codebase.
- Limit each change to a single focused issue; if multiple independent changes are necessary, please submit separate pull requests for each.
- Be responsive during code review, as much as possible.

## Quality and Sonar backlog

SonarCloud findings are tracked in [SONAR_BACKLOG.md](SONAR_BACKLOG.md). The
plan defines the priority order, the batches, the guardrails for rules such as
`readonly`, and the quality gate target. Please follow it when fixing code
smells: one rule or module per pull request, tests for complexity refactors and
no behaviour changes in mechanical batches.

## Resources

- [Contributing to Open Source on GitHub](https://guides.github.com/activities/contributing-to-open-source/)
- [Using Pull Requests](https://help.github.com/articles/using-pull-requests/)
- [GitHub Help](https://help.github.com)