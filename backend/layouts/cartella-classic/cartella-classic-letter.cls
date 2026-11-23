% -----------------------------------------------------------------------------
% cartella-classic-letter.cls -- "Cartella Classic" cover letter
%
% Part of Cartella. Copyright (C) 2026 dendevel.
% SPDX-License-Identifier: AGPL-3.0-or-later
%
% Implements the cover-letter part of the Cartella layout interface, API
% version 1 (docs/LAYOUTS.md): the CV's header band, sender block on the
% right, recipient on the left, then date, subject and the letter text.
% -----------------------------------------------------------------------------
\NeedsTeXFormat{LaTeX2e}
\ProvidesClass{cartella-classic-letter}[2026/11/15 Cartella Classic layout: cover letter]

\def\cc@language{ngerman}
\DeclareOption{ngerman}{\def\cc@language{ngerman}}
\DeclareOption{english}{\def\cc@language{english}}
\DeclareOption*{\ClassWarning{cartella-classic-letter}{Unknown option `\CurrentOption'}}
\ProcessOptions\relax

\LoadClass[a4paper]{article}
\RequirePackage{cartella-classic}
\RequirePackage[a4paper, left=2.5cm, right=2.5cm, top=2cm, bottom=2.5cm]{geometry}

\AddToHook{shipout/background}{\ifnum\value{page}=1 \cc@drawheader\fi}

% --- Letter data -------------------------------------------------------------------
\def\cc@sender{}
\def\cc@recipient{}
\def\cc@place{}
\def\cc@subject{}
\newtoks\cc@contacts
\newcommand{\lettersender}[1]{\def\cc@sender{#1}}
\newcommand{\lettercontact}[2]{\cc@contacts=\expandafter{\the\cc@contacts\cc@contactrow{#1}{#2}}}
% Rows of the sender table: a little extra space before the first contact.
\newcommand{\cc@contactrow}[2]{\cc@contactsep\cc@icon{#1}\ #2\gdef\cc@contactsep{\\}}
\newcommand{\letterrecipient}[1]{\def\cc@recipient{#1}}
\newcommand{\letterplace}[1]{\def\cc@place{#1}}
\newcommand{\lettersubject}[1]{\def\cc@subject{#1}}

% --- Letter ------------------------------------------------------------------------
\newenvironment{cvletter}[1]{%
  \normalsize
  \vspace*{\dimexpr\cc@headerheight+1.06cm\relax}%
  % Sender
  \ifx\cc@sender\@empty\def\cc@senderrows{}\else\def\cc@senderrows{\\ \cc@sender}\fi
  \gdef\cc@contactsep{\\[0.4em]}%
  {\raggedleft\small
    \begin{tabular}{@{}l@{}}
      \textbf{\cc@firstname\ \cc@lastname}\cc@senderrows
      \the\cc@contacts
    \end{tabular}\par}%
  \vspace{1.66cm}%
  % Recipient
  {\raggedright\cc@recipient\par}%
  \vspace{1.04cm}%
  % Place and date
  {\raggedleft\ifx\cc@place\@empty\else\cc@place, \fi\today\par}%
  \vspace{1.2em}%
  \ifx\cc@subject\@empty\else{\bfseries\cc@subject\par}\vspace{0.9em}\fi
  \setlength{\parskip}{0.5em}%
  #1\par
}{%
  \par
}

\newcommand{\letterclosing}[2]{%
  \par\vspace{1.2em}%
  #1\\[1.5em]%
  #2\par
  \vspace{0.6em}%
}
\newcommand{\letterenclosures}[1]{{\small\itshape #1\par}}
\newcommand{\letterps}[1]{{\small\itshape P.S. #1\par}}

\endinput
